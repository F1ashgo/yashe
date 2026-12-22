// 与后端 TourConfigValidator 规则一致，供后台 JSON 编辑器实时校验及查看器渲染前检查。

const MAX_ERRORS = 30
const MAX_LABEL = 200
const LIGHTING = new Set(['day', 'dusk', 'night'])
const UNITS = new Set(['mm', 'm'])
const PRIMITIVE_TYPES = new Set(['box', 'cyl', 'window', 'door', 'drawer', 'curtain', 'slidingPanel', 'screen'])
export const BUILTIN_FURNISHING_MODELS = new Set(['sofa', 'chair', 'single', 'double'])
const ASSET_KEY_RE = /^[A-Za-z0-9._-]{1,120}$/

type Json = unknown
type Obj = Record<string, Json>

const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: Json): v is number => typeof v === 'number' && Number.isFinite(v)
const text = (o: Json, f: string): string | null => {
  if (!isObj(o)) return null
  const v = o[f]
  return typeof v === 'string' && v.trim() !== '' ? v : null
}

export interface TourValidationOptions {
  /** 提供时校验配置引用的图片 key 是否存在（发布前检查） */
  imageAssetKeys?: Set<string>
  /** 提供时校验配置引用的自定义家具 .glb key 是否存在（发布前检查） */
  modelAssetKeys?: Set<string>
}

export function validateTourConfig(root: Json, options: TourValidationOptions = {}): string[] {
  const errors: string[] = []
  const add = (m: string) => { if (errors.length < MAX_ERRORS) errors.push(m) }
  const label = (o: Json, f: string, path: string) => {
    const v = text(o, f)
    if (v === null) add(`${path} 不能为空`)
    else if (v.length > MAX_LABEL) add(`${path} 不能超过 ${MAX_LABEL} 个字符`)
  }
  const vec3 = (v: Json, path: string) => {
    if (!Array.isArray(v) || v.length !== 3 || !v.every(isNum)) add(`${path} 必须是 3 个数字 [x, y, z]`)
  }
  const strArr = (v: Json, path: string) => {
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) add(`${path} 必须是字符串数组`)
  }
  const optArray = (o: Obj, f: string, check: (item: Json, path: string) => void) => {
    const v = o[f]
    if (v === undefined || v === null) return
    if (!Array.isArray(v)) { add(`${f} 必须是数组`); return }
    v.forEach((item, i) => check(item, `${f}[${i}]`))
  }
  const zone = (z: Json) =>
    isObj(z) && isNum(z.xMin) && isNum(z.xMax) && isNum(z.zMin) && isNum(z.zMax)
      && z.xMin < z.xMax && z.zMin < z.zMax

  if (!isObj(root)) return ['配置必须是 JSON 对象']
  if (root.version !== 1) add('version 必须为 1')

  const roomKeys = new Set<string>()
  if (!Array.isArray(root.rooms) || root.rooms.length === 0) add('rooms 必须是非空数组')
  else root.rooms.forEach((r, i) => {
    const key = text(r, 'key')
    if (key === null) add(`rooms[${i}].key 不能为空`)
    else if (roomKeys.has(key)) add(`rooms[${i}].key 重复：${key}`)
    else roomKeys.add(key)
    label(r, 'label', `rooms[${i}].label`)
  })

  const povIds = new Set<string>()
  if (!isObj(root.povs)) add('povs 必须是对象（按房间 key 分组）')
  else {
    for (const [room, list] of Object.entries(root.povs)) {
      if (!roomKeys.has(room)) add(`povs.${room} 对应的房间不存在`)
      if (!Array.isArray(list)) { add(`povs.${room} 必须是数组`); continue }
      list.forEach((p, i) => {
        const path = `povs.${room}[${i}]`
        const id = text(p, 'id')
        if (id === null) add(`${path}.id 不能为空`)
        else if (povIds.has(id)) add(`${path}.id 重复：${id}`)
        else povIds.add(id)
        label(p, 'name', `${path}.name`)
        vec3(isObj(p) ? p.pos : undefined, `${path}.pos`)
        vec3(isObj(p) ? p.target : undefined, `${path}.target`)
      })
    }
    if (povIds.size === 0) add('povs 至少需要一个视角')
  }

  optArray(root, 'hotspots', (h, path) => {
    const povId = text(h, 'povId')
    if (povId === null || !povIds.has(povId)) add(`${path}.povId 不存在：${povId}`)
    label(h, 'label', `${path}.label`)
    vec3(isObj(h) ? h.pos : undefined, `${path}.pos`)
  })

  if (root.guidedTourSeq !== undefined && root.guidedTourSeq !== null) {
    if (!Array.isArray(root.guidedTourSeq)) add('guidedTourSeq 必须是数组')
    else root.guidedTourSeq.forEach((id, i) => {
      if (typeof id !== 'string' || !povIds.has(id)) add(`guidedTourSeq[${i}] 视角不存在：${String(id)}`)
    })
  }

  optArray(root, 'walkableZones', (z, path) => {
    if (!zone(z)) add(`${path} 需要数字 xMin/xMax/zMin/zMax，且最小值小于最大值`)
  })

  const referencedImages: string[] = []
  optArray(root, 'roomPhotos', (p, path) => {
    const key = text(p, 'assetKey')
    if (key === null) add(`${path}.assetKey 不能为空`)
    else referencedImages.push(key)
    label(p, 'label', `${path}.label`)
    const room = text(p, 'room')
    if (room !== null && !roomKeys.has(room)) add(`${path}.room 不存在：${room}`)
    if (isObj(p) && p.subject !== undefined && (!Array.isArray(p.subject) || p.subject.length !== 2 || !p.subject.every(isNum))) {
      add(`${path}.subject 必须为平面坐标 [x, z]`)
    }
    const povId = text(p, 'povId')
    if (povId !== null && !povIds.has(povId)) add(`${path}.povId 不存在：${povId}`)
  })

  optArray(root, 'gallerySections', (s, path) => {
    label(s, 'title', `${path}.title`)
    const items = isObj(s) ? s.items : undefined
    if (!Array.isArray(items)) { add(`${path}.items 必须是数组`); return }
    items.forEach((it, i) => {
      const key = text(it, 'assetKey')
      if (key === null) add(`${path}.items[${i}].assetKey 不能为空`)
      else referencedImages.push(key)
    })
  })

  if (root.minimap !== undefined && root.minimap !== null) {
    const mm = root.minimap
    if (!isObj(mm) || !zone(mm.bounds)) add('minimap.bounds 需要有效的 xMin/xMax/zMin/zMax')
    const rooms = isObj(mm) ? mm.rooms : undefined
    if (rooms !== undefined && !Array.isArray(rooms)) add('minimap.rooms 必须是数组')
    else if (Array.isArray(rooms)) rooms.forEach((r, i) => {
      for (const f of ['x', 'z', 'w', 'd']) if (!isObj(r) || !isNum(r[f])) add(`minimap.rooms[${i}].${f} 必须是数字`)
      const room = text(r, 'room')
      if (room !== null && !roomKeys.has(room)) add(`minimap.rooms[${i}].room 不存在：${room}`)
    })
  }

  const toggleIds = new Set<string>()
  optArray(root, 'toggles', (t, path) => {
    const id = text(t, 'id')
    if (id === null) add(`${path}.id 不能为空`)
    else if (toggleIds.has(id)) add(`${path}.id 重复：${id}`)
    else toggleIds.add(id)
    label(t, 'label', `${path}.label`)
    const o = isObj(t) ? t : {}
    const kind = text(o, 'kind')
    if (kind !== null && kind !== 'visibility' && kind !== 'animation') add(`${path}.kind 只能是 visibility / animation`)
    if (kind !== 'animation') strArr(o.nodes, `${path}.nodes`)
    else if (o.nodes !== undefined && o.nodes !== null) strArr(o.nodes, `${path}.nodes`)
    if (o.nodesOff !== undefined && o.nodesOff !== null) strArr(o.nodesOff, `${path}.nodesOff`)
    if (o.defaultOn !== undefined && o.defaultOn !== null && typeof o.defaultOn !== 'boolean') add(`${path}.defaultOn 必须是 true/false`)
  })

  optArray(root, 'interiorLights', (l, path) => {
    vec3(isObj(l) ? l.pos : undefined, `${path}.pos`)
    const d = isObj(l) ? l.distance : undefined
    if (d !== undefined && d !== null && (!isNum(d) || d <= 0)) add(`${path}.distance 必须是正数`)
  })

  if (root.startPovId !== undefined && root.startPovId !== null
    && !(typeof root.startPovId === 'string' && povIds.has(root.startPovId))) {
    add(`startPovId 视角不存在：${String(root.startPovId)}`)
  }

  if (root.ceilingNodes !== undefined && root.ceilingNodes !== null) strArr(root.ceilingNodes, 'ceilingNodes')

  const lightingDefault = isObj(root.lighting) ? root.lighting.default : undefined
  if (lightingDefault !== undefined && lightingDefault !== null
    && !(typeof lightingDefault === 'string' && LIGHTING.has(lightingDefault))) {
    add('lighting.default 只能是 day / dusk / night')
  }

  if (root.comparisonTourId !== undefined && (!isNum(root.comparisonTourId) || !Number.isSafeInteger(root.comparisonTourId) || root.comparisonTourId <= 0)) {
    add('对比方案 ID 必须是正整数')
  }
  if (root.comparisonTourIds !== undefined && root.comparisonTourIds !== null) {
    if (!Array.isArray(root.comparisonTourIds)) {
      add('comparisonTourIds 必须是正整数数组')
    } else {
      root.comparisonTourIds.forEach((id, i) => {
        if (!isNum(id) || !Number.isSafeInteger(id) || id <= 0) {
          add(`comparisonTourIds[${i}] 必须是正整数`)
        }
      })
    }
  }
  const referencedModels: string[] = []
  if (root.geometry !== undefined && root.geometry !== null) {
    const g = root.geometry
    const checkPrims = (arr: Json, path: string, optional: boolean) => {
      if (arr === undefined || arr === null) { if (!optional) add(`${path} 必须是数组`); return }
      if (!Array.isArray(arr)) { add(`${path} 必须是数组`); return }
      arr.forEach((item, i) => {
        const pov = text(item, 'povId')
        if (pov && !povIds.has(pov)) add(`${path}[${i}].povId 不存在：${pov}`)
        const type = text(item, 'type')
        if (type === null || !PRIMITIVE_TYPES.has(type)) add(`${path}[${i}].type 无效`)
      })
    }
    if (!isObj(g)) {
      add('geometry 必须是对象')
    } else {
      const units = text(g, 'units')
      if (units !== null && !UNITS.has(units)) add('geometry.units 只能是 mm 或 m')
      if (g.ceilingHeight !== undefined && g.ceilingHeight !== null && (!isNum(g.ceilingHeight) || g.ceilingHeight <= 0)) {
        add('geometry.ceilingHeight 必须是正数')
      }
      optArray(g, 'furnishings', (item, path) => {
        const model = text(item, 'model')
        const isBuiltin = model !== null && BUILTIN_FURNISHING_MODELS.has(model)
        const isCustomGlb = model !== null && model.toLowerCase().endsWith('.glb') && ASSET_KEY_RE.test(model)
        if (!isBuiltin && !isCustomGlb) add(`${path}.model 不存在`)
        else if (isCustomGlb && model) referencedModels.push(model)
        if (!isObj(item)) return
        vec3(item.position, `${path}.position`)
        if (item.yaw !== undefined && !isNum(item.yaw)) add(`${path}.yaw 必须为数字`)
        if (item.povId !== undefined && !povIds.has(String(item.povId))) add(`${path}.povId 不存在`)
      })
      checkPrims(g.shared, 'geometry.shared', false)
      checkPrims(g.ceiling, 'geometry.ceiling', true)
    }
  }

  if (options.imageAssetKeys) {
    for (const key of new Set(referencedImages)) {
      if (!options.imageAssetKeys.has(key)) add(`配置引用的图片不存在：${key}`)
    }
  }
  if (options.modelAssetKeys) {
    for (const key of new Set(referencedModels)) {
      if (!options.modelAssetKeys.has(key)) add(`配置引用的家具模型不存在：${key}`)
    }
  }
  return errors
}

/** 配置中引用的全部图片 key（用于查看器预加载）。 */
export function collectImageAssetKeys(config: { roomPhotos?: { assetKey: string }[]; gallerySections?: { items: { assetKey: string }[] }[] }): string[] {
  const keys = new Set<string>()
  config.roomPhotos?.forEach((p) => p.assetKey && keys.add(p.assetKey))
  config.gallerySections?.forEach((s) => s.items?.forEach((i) => i.assetKey && keys.add(i.assetKey)))
  return [...keys]
}

/** 配置中引用的自定义家具 .glb key。 */
export function collectModelAssetKeys(config: { geometry?: { furnishings?: { model?: string }[] } }): string[] {
  const keys = new Set<string>()
  config.geometry?.furnishings?.forEach((f) => {
    if (f.model && !BUILTIN_FURNISHING_MODELS.has(f.model) && f.model.toLowerCase().endsWith('.glb')) {
      keys.add(f.model)
    }
  })
  return [...keys]
}

export function hasProceduralGeometry(root: unknown): boolean {
  if (!isObj(root) || !isObj(root.geometry)) return false
  return Array.isArray(root.geometry.shared) && root.geometry.shared.length > 0
}
