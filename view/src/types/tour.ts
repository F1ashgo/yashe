// TourSceneConfig v1 — 与后端 TourConfigValidator 保持一致。
// 坐标单位：米（与 glTF 一致），Y 轴向上。

export type Vec3 = [number, number, number]
export type LightingMode = 'day' | 'dusk' | 'night'
export type SceneType = 'glb' | 'procedural' | 'hybrid'

export interface TourRoom {
  key: string
  label: string
}

export interface TourPov {
  id: string
  name: string
  tag?: string
  desc?: string
  pos: Vec3
  target: Vec3
  /** true = 鸟瞰（OrbitControls）；false/省略 = 第一人称 Walk */
  isBird?: boolean
}

export interface TourHotspot {
  povId: string
  label: string
  pos: Vec3
}

export interface TourWalkZone {
  xMin: number
  xMax: number
  zMin: number
  zMax: number
}

export interface TourRoomPhoto {
  /** Optional subject on the floor plan in metres [x, z]. */
  subject?: [number, number]
  assetKey: string
  label: string
  room?: string
  povId?: string
}

export interface TourGallerySection {
  title: string
  items: { assetKey: string; caption?: string }[]
}

export interface TourMinimapRoom {
  room?: string
  label: string
  x: number
  z: number
  w: number
  d: number
  color?: string
}

export interface TourMinimap {
  bounds: TourWalkZone
  rooms?: TourMinimapRoom[]
}

export interface TourToggle {
  id: string
  label: string
  /** visibility = 控制 GLB 节点显隐（默认）；animation = 驱动门/窗帘/移门/电视等程序化机关 */
  kind?: 'visibility' | 'animation'
  /** 开启时显示的 GLB 节点 */
  nodes?: string[]
  /** 关闭时显示的 GLB 节点（如“门关闭”版本） */
  nodesOff?: string[]
  defaultOn?: boolean
}

export interface TourMaterialOverride {
  color: string
  roughness?: number
  metalness?: number
  transparent?: boolean
  opacity?: number
  emissive?: string
  emissiveIntensity?: number
}

export type TourPrimitive = { cutaway?: 'north' | 'south' | 'east' | 'west' } & (
  {
      type: 'box'
      /** [x1, d1, x2, d2, z1, z2]（z 为高度） */
      bounds: [number, number, number, number, number, number]
      mat: string
      round?: number
      roundSegs?: number
      arch?: boolean
      cutTop?: boolean
      rotX?: number
      rotY?: number
      rotZ?: number
      castShadow?: boolean
      receiveShadow?: boolean
      povId?: string
      name?: string
    }
  | {
      type: 'cyl'
      cx: number
      cd: number
      z1: number
      z2: number
      r: number
      rTop?: number
      mat: string
      segs?: number
      rotX?: number
      rotY?: number
      rotZ?: number
      castShadow?: boolean
      receiveShadow?: boolean
      povId?: string
      name?: string
    }
  | {
      type: 'window'
      /** [x1, d1, x2, d2] */
      bounds: [number, number, number, number]
      sillZ: number
      headZ: number
      orient: 'H' | 'V'
    }
  | {
      type: 'door'
      hx: number
      hd: number
      z1?: number
      width: number
      thick: number
      height: number
      closedAngle: number
      openAngle: number
      mat: string
      handle?: boolean
      toggleId?: string
    }
  | {
      type: 'drawer'
      bounds: [number, number, number, number, number, number]
      pullD: number
      mat: string
      boxMat?: string
      handleMat?: string
      dividers?: number
      toggleId?: string
    }
  | {
      type: 'curtain'
      x1: number
      x2: number
      d: number
      z1: number
      z2: number
      waves?: number
      mat?: string
      openScale?: number
      closedScale?: number
      toggleId?: string
    }
  | {
      type: 'slidingPanel'
      width: number
      z: number
      openX: number
      closedX?: number
      height?: number
      toggleId?: string
    }
  | {
      type: 'screen'
      /** [x, d, z] 屏幕底部中心点 */
      pos: Vec3
      width: number
      height: number
      rotY?: number
      frame?: boolean
      toggleId?: string
    }
)

export interface TourFurnishing {
  /** Built-in model name ('chair' | 'sofa' | 'single' | 'double') or uploaded .glb assetKey. */
  model: string
  /** Same units as the shell. Axes are X, height and depth. */
  position: Vec3
  yaw?: number
  povId?: string
}

export interface TourProceduralGeometry {
  liveMirrors?: boolean
  edgeShading?: boolean
  furnishings?: TourFurnishing[]
  /** 坐标单位，默认 mm（与建筑施工图及 Unit 13 一致） */
  units?: 'mm' | 'm'
  ceilingHeight?: number
  materials?: Record<string, TourMaterialOverride>
  exterior?: boolean
  /** x, depth, elevation, width, length in geometry units */
  contacts?: [number, number, number, number, number][]
  shared: TourPrimitive[]
  ceiling?: TourPrimitive[]
}

export interface TourInteriorLight {
  pos: Vec3
  color?: string
  distance?: number
}

export interface TourSceneConfig {
  comparisonTourId?: number
  /** Multi-plan comparison sibling tour IDs (for projects with 2+ plans). */
  comparisonTourIds?: number[]
  version: 1
  backgroundColor?: string
  environmentIntensity?: number
  startPovId?: string
  /** 鸟瞰模式下隐藏的 GLB 节点（天花板） */
  ceilingNodes?: string[]
  rooms: TourRoom[]
  povs: Record<string, TourPov[]>
  hotspots?: TourHotspot[]
  walkableZones?: TourWalkZone[]
  roomPhotos?: TourRoomPhoto[]
  gallerySections?: TourGallerySection[]
  minimap?: TourMinimap
  guidedTourSeq?: string[]
  toggles?: TourToggle[]
  interiorLights?: TourInteriorLight[]
  lighting?: { default?: LightingMode }
  /** 程序化 / 混合场景的 3D 几何定义 */
  geometry?: TourProceduralGeometry
}

export interface TourAssetMeta {
  id: number
  assetKey: string
  originalName: string
  assetType: 'image' | 'model'
  contentType: string
  fileSize: number
  createdAt: string
}

export type AnnotationCategory = 'material' | 'size' | 'layout' | 'lighting' | 'other'
export type AnnotationStatus = 'open' | 'in_progress' | 'resolved'

export interface TourAnnotation {
  originRevision?: number
  placements?: Record<number, Vec3 | null>
  reviews?: { revision: number; status: string; reply: string; date: string }[]
  unplaced?: boolean
  id: number
  tourId: number
  tourTitle?: string | null
  tourBadge?: string | null
  userId: number
  userName?: string | null
  userEmail?: string | null
  category: AnnotationCategory
  content: string
  pos: Vec3
  cameraPos: Vec3
  cameraTarget: Vec3
  roomKey?: string | null
  povId?: string | null
  isBird: boolean
  lighting?: LightingMode | null
  hasPhoto: boolean
  status: AnnotationStatus
  adminReply?: string | null
  reviewerName?: string | null
  reviewedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface TourSummary {
  id: number
  userId: number
  userName?: string | null
  userEmail?: string | null
  title: string
  subtitle?: string | null
  badge?: string | null
  coverAssetKey?: string | null
  sceneType: string
  status: number
  updatedAt: string
  openAnnotationCount?: number
  repliedAnnotationCount?: number
}

export interface TourDetail {
  revision?: number
  draftKey?: string
  versions?: { number: number; summary: string; publishedAt: string }[]
  id: number
  userId: number
  userName?: string | null
  userEmail?: string | null
  title: string
  subtitle?: string | null
  badge?: string | null
  coverAssetKey?: string | null
  sceneType: string
  modelAssetKey?: string | null
  status: number
  sceneConfig: TourSceneConfig
  assets: TourAssetMeta[]
  createdAt: string
  updatedAt: string
}

/** 新建方案时插入的最小可用骨架。 */
export const TOUR_CONFIG_SKELETON: TourSceneConfig = {
  version: 1,
  startPovId: 'bird_main',
  rooms: [
    { key: 'overview', label: '🏠 3D 鸟瞰全景' },
    { key: 'living', label: '🛋️ 客厅' },
  ],
  povs: {
    overview: [
      { id: 'bird_main', name: '主鸟瞰视角', tag: '全景', pos: [6, 9, 10], target: [0, 0.5, 0], isBird: true, desc: '全屋鸟瞰' },
    ],
    living: [
      { id: 'living_stand', name: '客厅站立视角', tag: '站姿 1.65m', pos: [0, 1.65, 2], target: [0, 1.3, 0], desc: '客厅第一视角' },
    ],
  },
  hotspots: [{ povId: 'living_stand', label: '🛋️ 进入客厅', pos: [0, 1.2, 1] }],
  walkableZones: [{ xMin: -3, xMax: 3, zMin: -3, zMax: 3 }],
  roomPhotos: [],
  gallerySections: [],
  guidedTourSeq: ['living_stand', 'bird_main'],
  toggles: [],
  lighting: { default: 'day' },
}
