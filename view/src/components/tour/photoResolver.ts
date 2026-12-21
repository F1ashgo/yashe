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
