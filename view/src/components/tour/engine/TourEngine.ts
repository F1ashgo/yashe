import { cameraPhotoContext } from '../photoResolver'
import { loadFurniture } from './furniture'
import { createHorizon } from './scenery'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { LightingMode, SceneType, TourPov, TourSceneConfig, TourWalkZone, Vec3 } from '../../../types/tour'
import { buildProceduralScene, type ProceduralSceneResult } from './proceduralBuilder'

export interface ViewSnapshot extends Pick<TourPov, 'pos' | 'target'> {
  state: EngineState
}

export interface EngineState {
  photoContext: { room: string; povId: string }
  povId: string
  room: string
  isBird: boolean
  lighting: LightingMode
  toggles: Record<string, boolean>
  hotspotsOn: boolean
  touring: boolean
  pointerLocked: boolean
}

export interface EngineOptions {
  container: HTMLElement
  config: TourSceneConfig
  sceneType?: SceneType
  model?: ArrayBuffer | null
  loadAssetBuffer?: (assetKey: string) => Promise<ArrayBuffer>
  onState: (patch: Partial<EngineState>) => void
}

export interface MeasureItem {
  id: number
  a: Vec3
  b: Vec3
  mm: number
}

interface PovEntry extends TourPov {
  room: string
}

interface CamAnim {
  startPos: THREE.Vector3
  startTarget: THREE.Vector3
  endPos: THREE.Vector3
  endTarget: THREE.Vector3
  startTime: number
  duration: number
}

const WALK_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'])
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'])
const MINIMAP_SIZE = 240
const MINIMAP_COLORS = ['#343230', '#2e3a3d', '#333b3f', '#3d3730', '#38343a', '#2f3833']

interface LightingPreset {
  background: number
  ground: number
  env: number
  hemiSky: number
  hemiGround: number
  hemi: number
  sunColor: number
  sun: number
  sunDir: THREE.Vector3
  interior: number
  emissive: number
  exposure: number
}

// 参照 Unit 13 的白天 / 黄昏 / 夜晚参数
const PRESETS: Record<LightingMode, LightingPreset> = {
  day: {
    background: 0xe8e5e0, ground: 0xdedbd5, env: 1, hemiSky: 0xf5f8ff, hemiGround: 0xd8cec0, hemi: 0.95,
    sunColor: 0xfff9f0, sun: 2.25, sunDir: new THREE.Vector3(-4.5, 10.5, 9.5).normalize(),
    interior: 0.25, emissive: 1, exposure: 1.05,
  },
  dusk: {
    background: 0x3a2c2b, ground: 0x463733, env: 0.6, hemiSky: 0xffc391, hemiGround: 0x63483b, hemi: 0.6,
    sunColor: 0xff9248, sun: 2.75, sunDir: new THREE.Vector3(-9.5, 4.2, 11.5).normalize(),
    interior: 1.45, emissive: 1.8, exposure: 1.0,
  },
  night: {
    background: 0x111521, ground: 0x161a24, env: 0.3, hemiSky: 0x41567a, hemiGround: 0x28211c, hemi: 0.3,
    sunColor: 0x6e8cc4, sun: 0.32, sunDir: new THREE.Vector3(-6, 8, 10).normalize(),
    interior: 2.75, emissive: 2.6, exposure: 1.1,
  },
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function parseGltf(buffer: ArrayBuffer): Promise<THREE.Group> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().parse(buffer, '', (gltf) => resolve(gltf.scene), (err) => reject(err))
  })
}

export class TourEngine {
  /** 配置引用但模型中找不到的节点名（后台预览时提示）。 */
  readonly missingNodes: string[] = []

  private readonly container: HTMLElement
  private readonly config: TourSceneConfig
  private readonly onState: (patch: Partial<EngineState>) => void

  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private controls: OrbitControls
  private pmrem: THREE.PMREMGenerator
  private envTexture: THREE.Texture
  private hemi = new THREE.HemisphereLight(0xf6f8ff, 0xd8cec0, 0.9)
  private sun = new THREE.DirectionalLight(0xfff9ee, 2.2)
  private interiorLights: THREE.PointLight[] = []
  private groundMat = new THREE.MeshStandardMaterial({ color: 0xdedbd5, roughness: 0.95 })
  private emissiveMats: { mat: THREE.MeshStandardMaterial; base: number }[] = []
  private envMats: { mat: THREE.MeshStandardMaterial; base: number }[] = []
  private bounds = new THREE.Box3()
  private center = new THREE.Vector3()
  private radius = 5

  private nodeIndex = new Map<string, THREE.Object3D[]>()
  private ceilingObjs: THREE.Object3D[] = []
  private toggleObjs = new Map<string, { on: THREE.Object3D[]; off: THREE.Object3D[] }>()

  private povById = new Map<string, PovEntry>()
  private state: EngineState

  private camAnim: CamAnim | null = null
  private walkYaw = 0
  private walkPitch = 0
  private walkVel = new THREE.Vector3()
  private keys: Record<string, boolean> = {}
  private padMove = { fwd: 0, right: 0, up: 0 }
  private draggingLook = false
  private lookPointerId: number | null = null
  private lastMouse: [number, number] = [0, 0]
  private downXY: [number, number] = [0, 0]
  private horizon?: ReturnType<typeof createHorizon>
  private ground?: THREE.Mesh
  private facades: THREE.Object3D[] = []
  private occluders: THREE.Mesh[] = []
  private sight = new THREE.Raycaster()
  private sightDir = new THREE.Vector3()
  private nextVisibilityCheck = 0
  private blocked: boolean[] = []
  private raycaster = new THREE.Raycaster()
  private pointerNdc = new THREE.Vector2()
  private procedural: ProceduralSceneResult | null = null

  private hotspotEls: (HTMLElement | null)[] = []
  private hotspotVecs: THREE.Vector3[]
  private annotationMode = false
  private onAnnotationPick: ((hit: { pos: Vec3; view: ViewSnapshot }) => void) | null = null
  private annotationVecs: THREE.Vector3[] = []
  private annotationEls: (HTMLElement | null)[] = []
  private annotationVisible = true
  private annBlocked: boolean[] = []
  private nextAnnVisibilityCheck = 0
  private lastMinimapKey = ''
  private measureMode = false
  private measureItems: MeasureItem[] = []
  private measureNextId = 1
  private measureStart: THREE.Vector3 | null = null
  private measurePreview: THREE.Vector3 | null = null
  private measureNextHover = 0
  private measureGroup = new THREE.Group()
  private measurePreviewGroup = new THREE.Group()
  private measureLabelEls: (HTMLElement | null)[] = []
  private measurePreviewEl: HTMLElement | null = null
  private onMeasureChange: ((items: MeasureItem[], hasStart: boolean) => void) | null = null
  private measureDotGeo = new THREE.SphereGeometry(0.013, 12, 10)
  private measureDotMat = new THREE.MeshBasicMaterial({ color: 0xf4b96b, depthTest: false, transparent: true, opacity: 0.96 })
  private measureLineMat = new THREE.LineBasicMaterial({ color: 0xf4b96b, depthTest: false, transparent: true, opacity: 0.95 })
  private measurePreviewLineMat = new THREE.LineBasicMaterial({ color: 0xffe2a8, depthTest: false, transparent: true, opacity: 0.85 })
  private minimapCanvas: HTMLCanvasElement | null = null
  private minimapCtx: CanvasRenderingContext2D | null = null

  private tourTimer: number | undefined
  private tourIdx = 0
  private rafId = 0
  private lastTime = performance.now()
  private resizeObserver: ResizeObserver
  private disposed = false
  private tmpVec = new THREE.Vector3()

  static async create(options: EngineOptions): Promise<TourEngine> {
    const model = options.model ? await parseGltf(options.model) : null
    const furniture = await loadFurniture(
      options.sceneType === 'glb' ? undefined : options.config.geometry?.furnishings,
      options.loadAssetBuffer,
    )
    return new TourEngine(options, model, furniture)
  }

  private constructor(options: EngineOptions, model: THREE.Group | null, furniture: Map<string, THREE.Group>) {
    this.container = options.container
    this.config = options.config
    this.onState = options.onState

    // ---------- renderer ----------
    const isSafari = typeof navigator !== 'undefined' && /^((?!chrome|android).)*safari/i.test(navigator.userAgent)
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    const { clientWidth: w, clientHeight: h } = this.container
    this.renderer.setSize(w, h)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSafari ? 1.5 : 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05
    this.renderer.domElement.className = 'tv-canvas'
    this.container.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color(this.config.backgroundColor ?? '#e6e3de')
    this.pmrem = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.envTexture = this.pmrem.fromScene(room, 0.04).texture
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose())
      }
    })
    this.scene.environment = this.envTexture

    this.camera = new THREE.PerspectiveCamera(44, w / Math.max(h, 1), 0.05, 200)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.maxPolarAngle = Math.PI * 0.495
    this.controls.minDistance = 0.05

    // ---------- model & procedural geometry ----------
    const contentRoot = new THREE.Group()
    if (model) contentRoot.add(model)
    if (this.config.geometry?.shared?.length && options.sceneType !== 'glb') {
      this.procedural = buildProceduralScene(this.config.geometry, furniture)
      if (this.procedural.mirrors.length || this.procedural.showerGlass.length) this.camera.layers.enable(1)
      contentRoot.add(this.procedural.root)
    }

    contentRoot.traverse((obj) => {
      if (obj.userData.cutaway && this.procedural && obj.parent === this.procedural.root) this.facades.push(obj)
      if (obj.name) {
        const list = this.nodeIndex.get(obj.name) ?? []
        list.push(obj)
        this.nodeIndex.set(obj.name, list)
      }
      if (obj instanceof THREE.Mesh) {
        if (model && obj.parent && !this.procedural?.root.getObjectById(obj.id)) {
          obj.castShadow = true
          obj.receiveShadow = true
        }
        const mats: THREE.Material[] = Array.isArray(obj.material) ? obj.material : [obj.material]
        if (mats.some(m => !m.transparent)) this.occluders.push(obj)
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial && !this.envMats.some((e) => e.mat === m)) {
            this.envMats.push({ mat: m, base: m.envMapIntensity })
          }
          if (m instanceof THREE.MeshStandardMaterial && m.emissive && m.emissive.getHex() !== 0) {
            if (!this.emissiveMats.some((e) => e.mat === m)) this.emissiveMats.push({ mat: m, base: m.emissiveIntensity })
          }
        })
      }
    })
    this.scene.add(contentRoot)
    this.bounds.setFromObject(contentRoot)
    if (this.bounds.isEmpty()) this.bounds.set(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 3, 3))
    this.bounds.getCenter(this.center)
    this.radius = Math.max(2, this.bounds.getSize(this.tmpVec).length() / 2)
    this.controls.maxDistance = this.radius * 5

    // ground
    const ground = new THREE.Mesh(new THREE.CircleGeometry(this.radius * 4, 64), this.groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.position.set(this.center.x, this.bounds.min.y - 0.002, this.center.z)
    ground.receiveShadow = true
    this.scene.add(ground)
    this.ground = ground
    if (this.procedural && this.config.geometry?.exterior) {
      this.horizon = createHorizon(this.center, this.radius)
      this.scene.add(this.horizon.mesh)
    }

    // ---------- lights ----------
    this.scene.add(this.hemi)
    this.sun.castShadow = true
    const shadowSize = isSafari ? 1024 : 2048
    this.sun.shadow.mapSize.set(shadowSize, shadowSize)
    const s = this.radius + 1
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: this.radius * 8 + 20 })
    this.sun.shadow.bias = -0.0005
    this.sun.target.position.copy(this.center)
    this.scene.add(this.sun, this.sun.target)
    this.measureGroup.name = 'MeasureOverlay'
    this.measurePreviewGroup.name = 'MeasurePreview'
    this.measureGroup.renderOrder = 999
    this.measurePreviewGroup.renderOrder = 1000
    this.scene.add(this.measureGroup, this.measurePreviewGroup)

    const lights = this.config.interiorLights?.length
      ? this.config.interiorLights
      : [{ pos: [this.center.x, this.bounds.max.y - 0.3, this.center.z] as [number, number, number], distance: this.radius * 1.6 }]
    lights.forEach((l) => {
      const pl = new THREE.PointLight(new THREE.Color(l.color ?? '#ffd6a3'), 0, l.distance ?? 6, 1.6)
      pl.position.set(l.pos[0], l.pos[1], l.pos[2])
      this.scene.add(pl)
      this.interiorLights.push(pl)
    })

    // ---------- config bindings ----------
    this.ceilingObjs = (this.config.ceilingNodes ?? []).flatMap((n) => this.lookupNodes(n))
    if (this.procedural?.ceilingGroup) this.ceilingObjs.push(this.procedural.ceilingGroup)
    const toggleState: Record<string, boolean> = {}
    for (const t of this.config.toggles ?? []) {
      if (t.kind !== 'animation') {
        this.toggleObjs.set(t.id, {
          on: (t.nodes ?? []).flatMap((n) => this.lookupNodes(n)),
          off: (t.nodesOff ?? []).flatMap((n) => this.lookupNodes(n)),
        })
      }
      toggleState[t.id] = t.defaultOn ?? true
    }
    for (const [room, list] of Object.entries(this.config.povs)) {
      list.forEach((p) => this.povById.set(p.id, { ...p, room }))
    }
    this.hotspotVecs = (this.config.hotspots ?? []).map((h) => new THREE.Vector3(...h.pos))

    const startId = this.config.startPovId && this.povById.has(this.config.startPovId)
      ? this.config.startPovId
      : ([...this.povById.values()].find((p) => p.isBird) ?? [...this.povById.values()][0]).id
    const startPov = this.povById.get(startId)!
    this.state = {
      photoContext: { room: startPov.room, povId: startId },
      povId: startId,
      room: startPov.room,
      isBird: !!startPov.isBird,
      lighting: this.config.lighting?.default ?? 'day',
      toggles: toggleState,
      hotspotsOn: true,
      touring: false,
      pointerLocked: false,
    }

    // ---------- events ----------
    const canvas = this.renderer.domElement
    canvas.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerCancel)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    document.addEventListener('pointerlockchange', this.onPointerLockChange)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(this.container)

    this.procedural?.curtains.forEach(c => {
      c.group.scale.x = this.state.toggles[c.toggleId] ? c.closedScale : c.openScale
    })
    this.applyLighting(this.state.lighting)
    this.goToPov(startId, 10)
    this.applyVisibility()
    this.onState({ ...this.state })
    this.rafId = requestAnimationFrame(this.animate)
  }

  // =====================================================================
  // Public API
  // =====================================================================

  captureView(): ViewSnapshot {
    return { pos: this.camera.position.toArray(), target: this.controls.target.toArray(), state: this.getState() }
  }

  restoreView({ pos, target, state }: ViewSnapshot) {
    const match = this.povById.get(state.povId) ?? [...this.povById.values()].find(p =>
      p.room === state.room && !!p.isBird === state.isBird)
    if (!match || !!match.isBird !== state.isBird) return false
    this.goToPov(match.id)
    if (!state.isBird && this.config.geometry?.shared.some(p => {
      if (p.type !== 'box' || p.mat !== 'wallCream') return false
      const k = this.config.geometry?.units === 'mm' ? 1000 : 1
      const [x,d,x2,d2,z,z2] = p.bounds
      return x <= pos[0]*k && pos[0]*k <= x2 && d <= pos[2]*k && pos[2]*k <= d2 &&
        z <= pos[1]*k && pos[1]*k <= z2
    })) return false
    this.camAnim = null
    this.camera.position.fromArray(pos)
    this.controls.target.fromArray(target)
    this.camera.lookAt(this.controls.target)
    if (!state.isBird) this.syncYawPitchFromCamera()
    this.setLighting(state.lighting)
    this.setHotspotsVisible(state.hotspotsOn)
    for (const id of Object.keys(this.state.toggles)) {
      if (Object.hasOwn(state.toggles, id)) this.setToggle(id, state.toggles[id])
    }
  }

  getState(): EngineState {
    return { ...this.state, toggles: { ...this.state.toggles } }
  }

  /** 用户主动切换视角（会停止自动导览）。 */
  selectPov(povId: string) {
    this.stopTour()
    this.goToPov(povId)
  }

  selectRoom(room: string) {
    const first = this.config.povs[room]?.[0]
    if (first) this.selectPov(first.id)
  }

  enterWalk() {
    this.stopTour()
    if (this.state.isBird) {
      const target = this.firstWalkPov()
      if (target) this.goToPov(target, 700)
    } else {
      this.renderer.domElement.requestPointerLock?.()
    }
  }

  enterBird() {
    this.stopTour()
    if (this.state.isBird) return
    const bird = [...this.povById.values()].find((p) => p.isBird)
    if (bird) this.goToPov(bird.id, 700)
  }

  setLighting(mode: LightingMode) {
    this.applyLighting(mode)
    this.renderer.shadowMap.needsUpdate = true
    this.onState({ lighting: mode })
  }

  setToggle(id: string, on: boolean) {
    this.state.toggles = { ...this.state.toggles, [id]: on }
    this.applyVisibility()
    this.renderer.shadowMap.needsUpdate = true
    this.onState({ toggles: this.state.toggles })
  }

  setHotspotsVisible(on: boolean) {
    this.state.hotspotsOn = on
    this.onState({ hotspotsOn: on })
  }

  setPadMove(fwd: number, right: number) {
    this.padMove.fwd = fwd
    this.padMove.right = right
  }

  setPadUp(up: number) {
    this.padMove.up = up
  }

  setHotspotElements(els: (HTMLElement | null)[]) {
    this.hotspotEls = els
  }

  setAnnotationMode(on: boolean, onPick?: (hit: { pos: Vec3; view: ViewSnapshot }) => void) {
    this.annotationMode = on
    this.onAnnotationPick = on ? (onPick ?? null) : null
    this.renderer.domElement.style.cursor = (on || this.measureMode) ? 'crosshair' : ''
  }

  setMeasureMode(on: boolean, onChange?: (items: MeasureItem[], hasStart: boolean) => void) {
    this.measureMode = on
    if (onChange) this.onMeasureChange = onChange
    if (!on) {
      this.measureStart = null
      this.measurePreview = null
      this.rebuildMeasurePreview()
    }
    this.renderer.domElement.style.cursor = (on || this.annotationMode) ? 'crosshair' : ''
    this.onMeasureChange?.([...this.measureItems], Boolean(this.measureStart))
  }

  setMeasureLabelElements(els: (HTMLElement | null)[], previewEl: HTMLElement | null) {
    this.measureLabelEls = els
    this.measurePreviewEl = previewEl
  }

  removeMeasure(id: number) {
    this.measureItems = this.measureItems.filter((m) => m.id !== id)
    this.rebuildMeasureLines()
    this.onMeasureChange?.([...this.measureItems], Boolean(this.measureStart))
  }

  clearMeasures() {
    this.measureItems = []
    this.measureStart = null
    this.measurePreview = null
    this.rebuildMeasureLines()
    this.rebuildMeasurePreview()
    this.onMeasureChange?.([], false)
  }

  cancelActiveMeasure() {
    if (!this.measureStart) return
    this.measureStart = null
    this.measurePreview = null
    this.rebuildMeasurePreview()
    this.onMeasureChange?.([...this.measureItems], false)
  }

  setAnnotationPins(pins: { pos: Vec3 }[], els: (HTMLElement | null)[], visible = true) {
    this.annotationVecs = pins.map((p) => new THREE.Vector3(...p.pos))
    this.annotationEls = els
    this.annotationVisible = visible
    this.annBlocked = []
    this.nextAnnVisibilityCheck = 0
  }

  flyToAnnotation(
    cameraPos: Vec3,
    cameraTarget: Vec3,
    opts: { isBird?: boolean; lighting?: LightingMode | null; room?: string | null; povId?: string | null } = {},
  ) {
    this.stopTour()
    const isBird = Boolean(opts.isBird)
    this.state.isBird = isBird
    this.controls.enabled = isBird
    if (opts.room) this.state.room = opts.room
    if (opts.povId) this.state.povId = opts.povId
    if (opts.lighting) this.applyLighting(opts.lighting)
    this.applyVisibility()
    this.camAnim = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: new THREE.Vector3(...cameraPos),
      endTarget: new THREE.Vector3(...cameraTarget),
      startTime: performance.now(),
      duration: 650,
    }
    this.onState({
      isBird: this.state.isBird,
      room: this.state.room,
      povId: this.state.povId,
      lighting: this.state.lighting,
    })
  }

  setMinimapCanvas(canvas: HTMLCanvasElement | null) {
    if (this.minimapCanvas) this.minimapCanvas.removeEventListener('click', this.onMinimapClick)
    this.minimapCanvas = canvas
    this.minimapCtx = canvas?.getContext('2d') ?? null
    this.lastMinimapKey = ''
    canvas?.addEventListener('click', this.onMinimapClick)
  }

  toggleTour() {
    if (this.state.touring) {
      this.stopTour()
      return
    }
    this.state.touring = true
    this.tourIdx = 0
    this.onState({ touring: true })
    this.nextTourStep()
  }

  stopTour() {
    if (!this.state.touring) return
    this.state.touring = false
    window.clearTimeout(this.tourTimer)
    this.onState({ touring: false })
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    window.clearTimeout(this.tourTimer)
    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    window.removeEventListener('pointercancel', this.onPointerCancel)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    document.removeEventListener('pointerlockchange', this.onPointerLockChange)
    if (document.pointerLockElement === canvas) document.exitPointerLock?.()
    this.setMinimapCanvas(null)
    this.resizeObserver.disconnect()
    this.controls.dispose()

    const textures = new Set<THREE.Texture>()
    const materials = new Set<THREE.Material>()
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose()
        ;(Array.isArray(obj.material) ? obj.material : [obj.material]).forEach((m: THREE.Material) => materials.add(m))
      }
    })
    materials.forEach((m) => {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value)
      m.dispose()
    })
    textures.forEach((t) => t.dispose())
    this.procedural?.mirrors.forEach(surface => surface.getRenderTarget().dispose())
    this.procedural?.showerGlass.forEach(({ pane }) => pane.getRenderTarget().dispose())
    this.measureDotGeo.dispose()
    this.measureDotMat.dispose()
    this.measureLineMat.dispose()
    this.measurePreviewLineMat.dispose()
    this.envTexture.dispose()
    this.pmrem.dispose()
    this.sun.shadow.map?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    canvas.remove()
  }

  // =====================================================================
  // Camera / navigation
  // =====================================================================

  private goToPov(povId: string, durationMs = 780) {
    const pov = this.povById.get(povId)
    if (!pov) return
    const isBird = !!pov.isBird
    this.state.povId = pov.id
    this.state.room = pov.room
    this.state.isBird = isBird
    this.controls.enabled = isBird
    this.camera.fov = this.fieldOfView()
    this.camera.updateProjectionMatrix()
    this.walkVel.set(0, 0, 0)
    if (isBird && document.pointerLockElement === this.renderer.domElement) document.exitPointerLock?.()
    this.applyVisibility()
    this.camAnim = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: new THREE.Vector3(...pov.pos),
      endTarget: new THREE.Vector3(...pov.target),
      startTime: performance.now(),
      duration: durationMs,
    }
    this.state.photoContext = { room: pov.room, povId: pov.id }
    this.onState({ povId: pov.id, room: pov.room, isBird, photoContext: this.state.photoContext })
  }

  private firstWalkPov(): string | undefined {
    const seq = this.config.guidedTourSeq ?? []
    return seq.find((id) => !this.povById.get(id)?.isBird)
      ?? [...this.povById.values()].find((p) => !p.isBird)?.id
  }

  private nextTourStep = () => {
    if (!this.state.touring) return
    const seq = this.config.guidedTourSeq?.length ? this.config.guidedTourSeq : [...this.povById.keys()]
    this.goToPov(seq[this.tourIdx % seq.length], 1150)
    this.tourIdx += 1
    this.tourTimer = window.setTimeout(this.nextTourStep, 3400)
  }

  private syncYawPitchFromCamera() {
    const dir = this.camera.getWorldDirection(this.tmpVec)
    this.walkYaw = Math.atan2(-dir.x, -dir.z)
    this.walkPitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.95, 0.95))
  }

  private applyWalkLook() {
    this.camera.quaternion.setFromEuler(new THREE.Euler(this.walkPitch, this.walkYaw, 0, 'YXZ'))
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion)
    this.controls.target.copy(this.camera.position).add(fwd.multiplyScalar(0.8))
  }

  private isWalkable(x: number, z: number): boolean {
    const zones: TourWalkZone[] = this.config.walkableZones ?? []
    if (zones.length === 0) {
      return x >= this.bounds.min.x - 0.5 && x <= this.bounds.max.x + 0.5
        && z >= this.bounds.min.z - 0.5 && z <= this.bounds.max.z + 0.5
    }
    return zones.some((zn) => x >= zn.xMin && x <= zn.xMax && z >= zn.zMin && z <= zn.zMax)
  }

  // =====================================================================
  // Visibility / lighting
  // =====================================================================

  private lookupNodes(name: string): THREE.Object3D[] {
    const found = this.nodeIndex.get(name) ?? this.nodeIndex.get(THREE.PropertyBinding.sanitizeNodeName(name))
    if (!found) {
      if (!this.missingNodes.includes(name)) this.missingNodes.push(name)
      return []
    }
    return found
  }

  private applyVisibility() {
    const visible = new Map<THREE.Object3D, boolean>()
    const and = (o: THREE.Object3D, v: boolean) => visible.set(o, (visible.get(o) ?? true) && v)

    this.toggleObjs.forEach((objs, id) => {
      const on = this.state?.toggles[id] ?? true
      objs.on.forEach((o) => and(o, on))
      objs.off.forEach((o) => and(o, !on))
    })
    const isBird = this.state?.isBird ?? true
    if (this.horizon && this.ground) {
      this.horizon.mesh.visible = !isBird
      this.ground.visible = isBird
    }
    this.ceilingObjs.forEach((o) => and(o, !isBird))
    visible.forEach((v, o) => { o.visible = v })

    // Procedural TV screen on/off state
    if (this.procedural) {
      this.procedural.screens.forEach((sc) => {
        const on = this.state?.toggles[sc.toggleId] ?? true
        sc.mesh.material = on ? this.procedural!.screenOnMat : this.procedural!.tvOffMat
        if (sc.ledMat) sc.ledMat.color.setHex(on ? 0x38d975 : 0xd93838)
      })
    }
  }

  private applyLighting(mode: LightingMode) {
    const p = PRESETS[mode]
    this.state.lighting = mode
    if (!this.config.backgroundColor || mode !== 'day') (this.scene.background as THREE.Color).setHex(p.background)
    else (this.scene.background as THREE.Color).set(this.config.backgroundColor)
    this.horizon?.light(mode)
    this.groundMat.color.setHex(p.ground)
    const envFactor = (this.config.environmentIntensity ?? 1) * p.env
    this.envMats.forEach(({ mat, base }) => { mat.envMapIntensity = base * envFactor })
    this.hemi.color.setHex(p.hemiSky)
    this.hemi.groundColor.setHex(p.hemiGround)
    this.hemi.intensity = p.hemi * (this.config.geometry?.edgeShading ? .82 : 1)
    this.sun.color.setHex(p.sunColor)
    this.sun.intensity = p.sun * (this.config.geometry?.edgeShading && mode === 'day' ? .58 : 1)
    this.sun.position.copy(this.center).addScaledVector(p.sunDir, this.radius * 2 + 8)
    this.interiorLights.forEach((l) => { l.intensity = p.interior })
    this.emissiveMats.forEach(({ mat, base }) => { mat.emissiveIntensity = base * (mat.transparent ? (mode === 'night' ? .03 : mode === 'dusk' ? .45 : 1) : p.emissive) })
    this.renderer.toneMappingExposure = p.exposure
  }

  // =====================================================================
  // Events
  // =====================================================================

  private onPointerDown = (e: PointerEvent) => {
    if (e.target !== this.renderer.domElement) return
    this.downXY = [e.clientX, e.clientY]
    if (!this.state.isBird && !this.camAnim && this.lookPointerId === null) {
      this.draggingLook = true
      this.lookPointerId = e.pointerId
      this.lastMouse = [e.clientX, e.clientY]
    }
  }

  private pickSurface(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)
    this.raycaster.layers.mask = this.camera.layers.mask
    const targets: THREE.Object3D[] = []
    const horizonMesh = this.horizon?.mesh
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (obj === this.ground || obj === horizonMesh) return
      for (let cur: THREE.Object3D | null = obj; cur; cur = cur.parent) {
        if (!cur.visible || cur === this.measureGroup || cur === this.measurePreviewGroup) return
      }
      targets.push(obj)
    })
    const hits = this.raycaster.intersectObjects(targets, false)
    this.raycaster.layers.set(0)
    return hits[0] ?? null
  }

  private snapAxis(start: THREE.Vector3, end: THREE.Vector3) {
    const dx = Math.abs(end.x - start.x)
    const dy = Math.abs(end.y - start.y)
    const dz = Math.abs(end.z - start.z)
    if (dx >= dy && dx >= dz) return new THREE.Vector3(end.x, start.y, start.z)
    if (dy >= dx && dy >= dz) return new THREE.Vector3(start.x, end.y, start.z)
    return new THREE.Vector3(start.x, start.y, end.z)
  }

  private clearGroupGeometries(group: THREE.Group) {
    while (group.children.length) {
      const child = group.children.pop()!
      if (child instanceof THREE.Line) child.geometry.dispose()
    }
  }

  private rebuildMeasureLines() {
    this.clearGroupGeometries(this.measureGroup)
    for (const item of this.measureItems) {
      const va = new THREE.Vector3(...item.a)
      const vb = new THREE.Vector3(...item.b)
      const lineGeo = new THREE.BufferGeometry().setFromPoints([va, vb])
      const line = new THREE.Line(lineGeo, this.measureLineMat)
      line.renderOrder = 999
      const da = new THREE.Mesh(this.measureDotGeo, this.measureDotMat)
      da.position.copy(va); da.renderOrder = 1000
      const db = new THREE.Mesh(this.measureDotGeo, this.measureDotMat)
      db.position.copy(vb); db.renderOrder = 1000
      this.measureGroup.add(line, da, db)
    }
  }

  private rebuildMeasurePreview() {
    this.clearGroupGeometries(this.measurePreviewGroup)
    if (!this.measureStart) return
    const da = new THREE.Mesh(this.measureDotGeo, this.measureDotMat)
    da.position.copy(this.measureStart); da.renderOrder = 1000
    this.measurePreviewGroup.add(da)
    if (this.measurePreview) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([this.measureStart, this.measurePreview])
      const line = new THREE.Line(lineGeo, this.measurePreviewLineMat)
      line.renderOrder = 999
      const db = new THREE.Mesh(this.measureDotGeo, this.measureDotMat)
      db.position.copy(this.measurePreview); db.renderOrder = 1000
      this.measurePreviewGroup.add(line, db)
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.measureMode && this.measureStart && !this.draggingLook && document.pointerLockElement !== this.renderer.domElement) {
      const now = performance.now()
      if (now >= this.measureNextHover) {
        this.measureNextHover = now + 35
        const hit = this.pickSurface(e.clientX, e.clientY)
        if (hit) {
          this.measurePreview = e.shiftKey ? this.snapAxis(this.measureStart, hit.point) : hit.point.clone()
          this.rebuildMeasurePreview()
        }
      }
    }
    if (this.state.isBird) return
    if (document.pointerLockElement === this.renderer.domElement) {
      this.walkYaw -= e.movementX * 0.0024
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - e.movementY * 0.0024, -1.35, 1.35)
      this.applyWalkLook()
    } else if (this.draggingLook && e.pointerId === this.lookPointerId) {
      const dx = e.clientX - this.lastMouse[0]
      const dy = e.clientY - this.lastMouse[1]
      this.lastMouse = [e.clientX, e.clientY]
      this.walkYaw -= dx * 0.0042
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - dy * 0.0042, -1.35, 1.35)
      this.applyWalkLook()
    }
  }

  private onPointerCancel = (e: PointerEvent) => {
    if (e.pointerId === this.lookPointerId) {
      this.draggingLook = false
      this.lookPointerId = null
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.lookPointerId) {
      this.draggingLook = false
      this.lookPointerId = null
    }
    if (document.pointerLockElement === this.renderer.domElement) return
    if (Math.hypot(e.clientX - this.downXY[0], e.clientY - this.downXY[1]) > 6) return
    if (e.target !== this.renderer.domElement) return
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointerNdc, this.camera)

    if (this.measureMode) {
      const hit = this.pickSurface(e.clientX, e.clientY)
      if (!hit) return
      if (!this.measureStart) {
        this.measureStart = hit.point.clone()
        this.measurePreview = null
        this.rebuildMeasurePreview()
        this.onMeasureChange?.([...this.measureItems], true)
      } else {
        const end = e.shiftKey ? this.snapAxis(this.measureStart, hit.point) : hit.point.clone()
        const mm = Math.round(this.measureStart.distanceTo(end) * 1000)
        const item: MeasureItem = {
          id: this.measureNextId++,
          a: [this.measureStart.x, this.measureStart.y, this.measureStart.z],
          b: [end.x, end.y, end.z],
          mm,
        }
        this.measureItems = [...this.measureItems, item]
        this.measureStart = null
        this.measurePreview = null
        this.rebuildMeasureLines()
        this.rebuildMeasurePreview()
        this.onMeasureChange?.([...this.measureItems], false)
      }
      return
    }

    if (this.annotationMode && this.onAnnotationPick) {
      const hit = this.pickSurface(e.clientX, e.clientY)
      if (hit) {
        const pt = hit.point.clone()
        if (hit.face) {
          const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
          pt.addScaledVector(normal, 0.025)
        }
        const pos: Vec3 = [
          Math.round(pt.x * 1000) / 1000,
          Math.round(pt.y * 1000) / 1000,
          Math.round(pt.z * 1000) / 1000,
        ]
        this.onAnnotationPick({ pos, view: this.captureView() })
      }
      return
    }

    if (!this.procedural?.clickableMeshes.length) return
    const hits = this.raycaster.intersectObjects(this.procedural.clickableMeshes, false)
    const hit = hits.find((h) => {
      let cur: THREE.Object3D | null = h.object
      while (cur) { if (!cur.visible) return false; cur = cur.parent }
      return true
    })
    const povId = hit?.object.userData?.povId
    if (hit && typeof povId === 'string' && !this.obstructed(hit.point)) this.selectPov(povId)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return
    if (WALK_KEYS.has(e.code)) e.preventDefault()
    this.keys[e.code] = true
    if (this.state.isBird && MOVE_KEYS.has(e.code)) {
      this.stopTour()
      const target = this.firstWalkPov()
      if (target) this.goToPov(target, 550)
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false
  }

  private onBlur = () => {
    this.keys = {}
    this.padMove = { fwd: 0, right: 0, up: 0 }
  }

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement
    this.state.pointerLocked = locked
    this.onState({ pointerLocked: locked })
  }

  private onMinimapClick = (e: MouseEvent) => {
    const mm = this.config.minimap
    const canvas = this.minimapCanvas
    if (!mm || !canvas) return
    const rect = canvas.getBoundingClientRect()
    const px = (e.clientX - rect.left) * (MINIMAP_SIZE / rect.width)
    const py = (e.clientY - rect.top) * (MINIMAP_SIZE / rect.height)
    const { scale, ox, oy } = this.minimapTransform()
    const x = (px - ox) / scale + mm.bounds.xMin
    const z = (py - oy) / scale + mm.bounds.zMin
    const hit = mm.rooms?.find((r) => r.room && x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)
    if (hit?.room) {
      this.selectRoom(hit.room)
    } else if (!this.state.isBird && this.isWalkable(x, z)) {
      this.stopTour()
      this.camera.position.x = x
      this.camera.position.z = z
      this.applyWalkLook()
    }
  }

  private fieldOfView() {
    // Preserve a minimum horizontal angle on portrait displays.
    if (!this.state.isBird) return 66
    return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(22)) / Math.min(1, this.camera.aspect)))
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (w === 0 || h === 0) return
    this.camera.aspect = w / h
    this.camera.fov = this.fieldOfView()
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  // =====================================================================
  // Frame loop
  // =====================================================================

  private animate = (now: number) => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.animate)
    const dt = Math.min(0.05, (now - this.lastTime) / 1000)
    this.lastTime = now

    if (this.camAnim) {
      const a = this.camAnim
      const t = Math.min(1, (now - a.startTime) / a.duration)
      const ease = 1 - Math.pow(1 - t, 3)
      this.camera.position.lerpVectors(a.startPos, a.endPos, ease)
      this.controls.target.lerpVectors(a.startTarget, a.endTarget, ease)
      this.camera.lookAt(this.controls.target)
      if (t >= 1) {
        this.camAnim = null
        if (!this.state.isBird) this.syncYawPitchFromCamera()
      }
    } else if (!this.state.isBird) {
      const k = this.keys
      const speed = k.ShiftLeft || k.ShiftRight ? 2.6 : k.AltLeft || k.AltRight ? 0.65 : 1.45
      const fwdIn = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) + this.padMove.fwd
      const rightIn = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0) + this.padMove.right
      const upIn = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0) + this.padMove.up
      const fwd = new THREE.Vector3(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw))
      const right = new THREE.Vector3(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw))
      const targetVel = new THREE.Vector3().addScaledVector(fwd, fwdIn * speed).addScaledVector(right, rightIn * speed)
      targetVel.y = upIn
      this.walkVel.lerp(targetVel, 1 - Math.exp(-12 * dt))
      if (this.walkVel.lengthSq() > 1e-5) {
        const pos = this.camera.position
        const nextX = pos.x + this.walkVel.x * dt
        const nextZ = pos.z + this.walkVel.z * dt
        if (this.isWalkable(nextX, pos.z)) pos.x = nextX
        if (this.isWalkable(pos.x, nextZ)) pos.z = nextZ
        const maxCamY = Math.max(this.bounds.min.y + 2.35, this.bounds.max.y - 0.20)
        pos.y = THREE.MathUtils.clamp(pos.y + this.walkVel.y * dt, Math.max(0.20, this.bounds.min.y + 0.38), maxCamY)
        this.applyWalkLook()
      }
    } else {
      this.controls.update()
    }

    // Smooth procedural animations (doors, curtains, sliding glass panels, drawers)
    if (this.procedural) {
      const k = Math.min(1, dt * 8)
      let moved = false
      this.procedural.doors.forEach((d) => {
        const on = this.state.toggles[d.toggleId] ?? true
        const delta = (on ? d.open : d.closed) - d.pivot.rotation.y
        if (Math.abs(delta) > 0.0005) { d.pivot.rotation.y += delta * k; moved = true }
      })
      this.procedural.curtains.forEach((c) => {
        const closed = this.state.toggles[c.toggleId] ?? false
        const delta = (closed ? c.closedScale : c.openScale) - c.group.scale.x
        if (Math.abs(delta) > 0.0005) { c.group.scale.x += delta * k; moved = true }
      })
      this.procedural.slidingPanels.forEach((s) => {
        const open = this.state.toggles[s.toggleId] ?? true
        const delta = (open ? s.openX : s.closedX) - s.group.position.x
        if (Math.abs(delta) > 0.0005) { s.group.position.x += delta * k; moved = true }
      })
      this.procedural.drawers.forEach((dr) => {
        const open = this.state.toggles[dr.toggleId] ?? true
        const delta = (open ? dr.openZ : dr.closedZ) - dr.group.position.z
        if (Math.abs(delta) > 0.0005) { dr.group.position.z += delta * k; moved = true }
      })
      if (moved) this.renderer.shadowMap.needsUpdate = true
    }

    if (this.facades.length) {
      const dir = this.tmpVec.subVectors(this.camera.position, this.controls.target)
      const threshold = Math.hypot(dir.x, dir.z) * 0.22
      const sides: Record<string, number> = { south: dir.z, north: -dir.z, east: dir.x, west: -dir.x }
      for (const wall of this.facades) wall.visible = !this.state.isBird || !(sides[wall.userData.cutaway] > threshold)
    }
    this.procedural?.showerGlass.forEach(({ faceCamera }) => faceCamera(this.camera.position))
    if (this.procedural?.mirrors.length) {
      let nearest = 5.5
      let active
      for (const surface of this.procedural.mirrors) {
        surface.visible = false
        if (this.state.isBird) continue
        const delta = this.tmpVec.subVectors(this.camera.position, surface.position)
        const distance = delta.length()
        if (distance < nearest && (surface.rotation.y === Math.PI ? -delta.z : delta.x) > 0) {
          active = surface
          nearest = distance
        }
      }
      if (active) active.visible = true
    }
    this.renderer.render(this.scene, this.camera)
    this.updateHotspots()
    this.updateAnnotationPins()
    this.updateMeasureLabels()
    this.updatePhotoContext(now)
    this.drawMinimap()
  }

  private nextPhotoCheck = 0

  private updatePhotoContext(now: number) {
    if (this.camAnim || now < this.nextPhotoCheck || !this.config.roomPhotos?.length) return
    this.nextPhotoCheck = now + 100
    const previous = this.state.photoContext
    const photoContext = cameraPhotoContext(this.config, {
      room: this.state.room, povId: this.state.povId, isBird: this.state.isBird,
      position: this.camera.position, direction: this.camera.getWorldDirection(this.tmpVec),
    }, previous)
    if (previous.room === photoContext.room && previous.povId === photoContext.povId) return
    this.state.photoContext = photoContext
    this.onState({ photoContext })
  }

  private obstructed(point: THREE.Vector3) {
    const dir = this.sightDir.subVectors(point, this.camera.position)
    this.sight.far = dir.length() - 0.025
    this.sight.set(this.camera.position, dir.normalize())
    return this.sight.intersectObjects(this.occluders, false).some(hit => {
      for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) {
        if (!node.visible) return false
      }
      return true
    })
  }

  private updateHotspots() {
    const refresh = this.lastTime >= this.nextVisibilityCheck
    if (refresh) this.nextVisibilityCheck = this.lastTime + 100
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const hotspots = this.config.hotspots ?? []
    const placed: { x: number; y: number; half: number }[] = []
    this.hotspotEls.forEach((el, i) => {
      if (!el) return
      const spot = hotspots[i]
      if (!spot || !this.state.hotspotsOn || (spot.povId === this.state.povId && !this.state.isBird)) {
        el.style.display = 'none'
        return
      }
      const p = this.tmpVec.copy(this.hotspotVecs[i]).project(this.camera)
      if (Math.abs(p.z) > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || this.camAnim) {
        el.style.display = 'none'
        return
      }
      if (refresh || this.blocked[i] === undefined) this.blocked[i] = this.obstructed(this.hotspotVecs[i])
      if (this.blocked[i]) {
        el.style.display = 'none'
        return
      }
      const half = 20 + spot.label.length * 5.5
      const x = (p.x * 0.5 + 0.5) * w
      const y = (-p.y * 0.5 + 0.5) * h
      if (x < half || x > w - half || y < 40 || y > h - 24 ||
          placed.some(b => Math.abs(x - b.x) < half + b.half && Math.abs(y - b.y) < 36)) {
        el.style.display = 'none'
        return
      }
      placed.push({ x, y, half })
      el.style.display = 'flex'
      el.style.left = `${x}px`
      el.style.top = `${y}px`
    })
  }

  private updateAnnotationPins() {
    const refresh = this.lastTime >= this.nextAnnVisibilityCheck
    if (refresh) this.nextAnnVisibilityCheck = this.lastTime + 150
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.annotationEls.forEach((el, i) => {
      if (!el) return
      const vec = this.annotationVecs[i]
      if (!vec || !this.annotationVisible) {
        if (el.style.display !== 'none') el.style.display = 'none'
        return
      }
      const p = this.tmpVec.copy(vec).project(this.camera)
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) {
        if (el.style.display !== 'none') el.style.display = 'none'
        return
      }
      const x = Math.round((p.x * 0.5 + 0.5) * w)
      const y = Math.round((-p.y * 0.5 + 0.5) * h)
      if (el.style.display !== 'flex') el.style.display = 'flex'
      el.style.left = `${x}px`
      el.style.top = `${y}px`
      if (refresh || this.annBlocked[i] === undefined) this.annBlocked[i] = this.obstructed(vec)
      const occ = this.annBlocked[i] ? '1' : '0'
      if (el.dataset.occluded !== occ) el.dataset.occluded = occ
    })
  }

  private updateMeasureLabels() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const projectToEl = (el: HTMLElement | null, mid: THREE.Vector3) => {
      if (!el) return
      const p = this.tmpVec.copy(mid).project(this.camera)
      if (p.z > 1 || p.z < -1 || Math.abs(p.x) > 1.08 || Math.abs(p.y) > 1.08) {
        if (el.style.display !== 'none') el.style.display = 'none'
        return
      }
      if (el.style.display !== 'inline-flex') el.style.display = 'inline-flex'
      el.style.left = `${Math.round((p.x * 0.5 + 0.5) * w)}px`
      el.style.top = `${Math.round((-p.y * 0.5 + 0.5) * h)}px`
    }
    this.measureItems.forEach((m, i) => {
      const mid = new THREE.Vector3((m.a[0] + m.b[0]) * 0.5, (m.a[1] + m.b[1]) * 0.5, (m.a[2] + m.b[2]) * 0.5)
      projectToEl(this.measureLabelEls[i] ?? null, mid)
    })
    if (this.measurePreviewEl) {
      if (this.measureMode && this.measureStart && this.measurePreview) {
        const mid = this.measureStart.clone().add(this.measurePreview).multiplyScalar(0.5)
        const mm = Math.round(this.measureStart.distanceTo(this.measurePreview) * 1000)
        this.measurePreviewEl.textContent = `${mm} mm`
        projectToEl(this.measurePreviewEl, mid)
      } else if (this.measurePreviewEl.style.display !== 'none') {
        this.measurePreviewEl.style.display = 'none'
      }
    }
  }

  private minimapTransform() {
    const b = this.config.minimap!.bounds
    const pad = 12
    const avail = MINIMAP_SIZE - pad * 2
    const scale = Math.min(avail / (b.xMax - b.xMin), avail / (b.zMax - b.zMin))
    const ox = pad + (avail - (b.xMax - b.xMin) * scale) / 2
    const oy = pad + (avail - (b.zMax - b.zMin) * scale) / 2
    return { scale, ox, oy }
  }

  private drawMinimap() {
    const ctx = this.minimapCtx
    const mm = this.config.minimap
    if (!ctx || !mm) return
    const dir = this.camera.getWorldDirection(this.tmpVec)
    const ang = Math.atan2(dir.z, dir.x)
    const key = `${this.camera.position.x.toFixed(2)},${this.camera.position.z.toFixed(2)},${ang.toFixed(2)},${this.state.photoContext.room ?? ''}`
    if (key === this.lastMinimapKey) return
    this.lastMinimapKey = key
    const { scale, ox, oy } = this.minimapTransform()
    const toMM = (x: number, z: number): [number, number] => [ox + (x - mm.bounds.xMin) * scale, oy + (z - mm.bounds.zMin) * scale]
    ctx.clearRect(0, 0, MINIMAP_SIZE, MINIMAP_SIZE)
    ;(mm.rooms ?? []).forEach((r, i) => {
      const [px, py] = toMM(r.x, r.z)
      const active = r.room && r.room === this.state.photoContext.room
      ctx.fillStyle = r.color ?? MINIMAP_COLORS[i % MINIMAP_COLORS.length]
      ctx.fillRect(px, py, r.w * scale, r.d * scale)
      ctx.strokeStyle = active ? '#d4a373' : 'rgba(255,255,255,0.22)'
      ctx.lineWidth = active ? 2 : 1.2
      ctx.strokeRect(px, py, r.w * scale, r.d * scale)
      ctx.fillStyle = 'rgba(240,234,225,0.72)'
      ctx.font = '10px -apple-system, "PingFang SC", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(r.label, px + (r.w * scale) / 2, py + (r.d * scale) / 2 + 3)
    })
    const [cx, cy] = toMM(this.camera.position.x, this.camera.position.z)
    ctx.fillStyle = 'rgba(212, 163, 115, 0.30)'
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.arc(cx, cy, 26, ang - 0.45, ang + 0.45)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#d4a373'
    ctx.beginPath()
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
}

/** 创建渲染器前检测 WebGL 是否可用。 */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}
