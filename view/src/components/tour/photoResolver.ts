import type { TourRoomPhoto, TourSceneConfig } from '../../types/tour'

interface PhotoContext {
  room: string
  povId: string
}

/**
 * 选出与当前状态最匹配的实景图：所有已指定字段都必须匹配，
 * 指定越具体（povId > room）优先级越高。
 */
export function resolveRoomPhoto(config: TourSceneConfig, ctx: PhotoContext): TourRoomPhoto | null {
  let best: TourRoomPhoto | null = null
  let bestScore = -1
  for (const photo of config.roomPhotos ?? []) {
    if (photo.povId && photo.povId !== ctx.povId) continue
    if (photo.room && photo.room !== ctx.room) continue
    const score = (photo.povId ? 2 : 0) + (photo.room ? 1 : 0)
    if (score > bestScore) {
      best = photo
      bestScore = score
    }
  }
  return best
}

type Point = { x: number; z: number }
export interface CameraPhotoContext extends PhotoContext {
  isBird: boolean
  position: Point
  direction: Point
}

// The active navigation preset remains separate from the live reference.
// A camera edit must still apply to the preset the designer selected.
export function cameraPhotoContext(config: TourSceneConfig, camera: CameraPhotoContext, previous?: PhotoContext): PhotoContext {
  const { position: pos, direction: dir, isBird } = camera
  const alignment = (dx: number, dz: number) =>
    (dir.x * dx + dir.z * dz) / Math.max(1e-6, Math.hypot(dx, dz) * Math.hypot(dir.x, dir.z))
  const selected = config.povs[camera.room]?.find(p => p.id === camera.povId)
  if (selected && !isBird && Math.hypot(pos.x - selected.pos[0], pos.z - selected.pos[2]) < .12 &&
      alignment(selected.target[0] - selected.pos[0], selected.target[2] - selected.pos[2]) > .97) {
    return { room: camera.room, povId: camera.povId }
  }

  const areas = config.minimap?.rooms ?? []
  const contains = (area: typeof areas[number], margin: number) =>
    pos.x >= area.x - margin && pos.x <= area.x + area.w + margin &&
    pos.z >= area.z - margin && pos.z <= area.z + area.d + margin
  const prior = areas.find(a => a.room && a.room === previous?.room && contains(a, .08))
  const current = areas.find(a => a.room && contains(a, 0))
  const room = isBird ? camera.room : prior?.room ?? current?.room ??
    (previous?.room && areas.some(a => a.room === previous.room) ? previous.room : camera.room)

  let povId = ''
  let best = -Infinity
  for (const p of config.povs[room] ?? []) {
    if (!!p.isBird !== isBird) continue
    const photo = config.roomPhotos?.find(f => f.povId === p.id && (!f.room || f.room === room))
    // A bird's-eye direction without a specific image uses the room default.
    if (!photo && !isBird && !config.roomPhotos?.some(f => f.room === room && !f.povId)) continue
    const subject = Array.isArray(photo?.subject) ? photo.subject : undefined
    const [tx, tz] = subject ?? [p.target[0], p.target[2]]
    const facing = subject ? alignment(tx - pos.x, tz - pos.z) : alignment(tx - p.pos[0], tz - p.pos[2])
    const distance = isBird ? 0 : Math.hypot((subject?.[0] ?? p.pos[0]) - pos.x, (subject?.[1] ?? p.pos[2]) - pos.z)
    const score = facing - .38 * distance + (previous?.povId === p.id ? .15 : 0)
    if (score > best) {
      best = score
      povId = p.id
    }
  }
  return { room, povId }
}
