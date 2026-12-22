import { createShowerGlass } from './showerGlass'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { diningStone, roundedSlab, shadeShell } from './surfaces'
import { finishes } from '../../../utils/tourFinishes'
import { createContactMaterial } from './scenery'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { TourMaterialOverride, TourPrimitive, TourProceduralGeometry } from '../../../types/tour'

export interface DoorAnim {
  pivot: THREE.Group
  closed: number
  open: number
  toggleId: string
}

export interface CurtainAnim {
  group: THREE.Group
  openScale: number
  closedScale: number
  toggleId: string
}

export interface SlidingPanelAnim {
  group: THREE.Group
  openX: number
  closedX: number
  toggleId: string
}

export interface DrawerAnim {
  group: THREE.Group
  openZ: number
  closedZ: number
  toggleId: string
}

export interface ScreenControl {
  mesh: THREE.Mesh
  ledMat: THREE.MeshBasicMaterial | null
  toggleId: string
}

export interface ProceduralSceneResult {
  mirrors: Reflector[]
  showerGlass: ReturnType<typeof createShowerGlass>[]
  root: THREE.Group
  ceilingGroup: THREE.Group | null
  clickableMeshes: THREE.Object3D[]
  doors: DoorAnim[]
  curtains: CurtainAnim[]
  slidingPanels: SlidingPanelAnim[]
  drawers: DrawerAnim[]
  screens: ScreenControl[]
  screenOnMat: THREE.Material
  tvOffMat: THREE.Material
  ledWarmMat: THREE.MeshStandardMaterial
}

// =====================================================================
// Procedural PBR Canvas Textures (Unit 13 palette)
// =====================================================================

function makeWalnutTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  // Periodic grain and fine pores, stable across plan changes.
  const pixels = ctx.createImageData(512, 512)
  for (let y = 0; y < 512; y++) {
    const t = y * Math.PI / 256
    for (let x = 0; x < 512; x++) {
      const u = x * Math.PI / 256
      const grain = u + 0.045 * Math.sin(t + 3 * u) + 0.016 * Math.cos(2 * t - 7 * u)
      const v = 8 * Math.sin(7 * grain) + 5 * Math.sin(19 * grain + Math.sin(t))
        + 4 * Math.cos(65 * grain) + 3 * Math.sin(173 * grain + Math.cos(t * 4))
        + 4 * Math.sin(x * 327.17 + y * 52.8)
      const i = 4 * (y * 512 + x)
      pixels.data[i] = 94 + v
      pixels.data[i + 1] = 63 + v * 0.82
      pixels.data[i + 2] = 45 + v * 0.6
      pixels.data[i + 3] = 255
    }
  }
  ctx.putImageData(pixels, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeGreigeTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#d8d1c7'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 360; i++) {
    const x = Math.random() * 512
    const y = Math.random() * 512
    const r = 18 + Math.random() * 52
    const g = ctx.createRadialGradient(x, y, 2, x, y, r)
    g.addColorStop(0, i % 2 ? 'rgba(232,226,216,0.16)' : 'rgba(188,180,170,0.12)')
    g.addColorStop(1, 'rgba(216,209,199,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.strokeStyle = 'rgba(150, 143, 134, 0.5)'
  ctx.lineWidth = 2.5
  ctx.strokeRect(1.25, 1.25, 509.5, 509.5)
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping

  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeMicrocementTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#b4afa7'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 512
    const y = Math.random() * 512
    const r = 14 + Math.random() * 44
    const g = ctx.createRadialGradient(x, y, 1, x, y, r)
    g.addColorStop(0, i % 2 ? 'rgba(200,196,188,0.18)' : 'rgba(146,142,135,0.16)')
    g.addColorStop(1, 'rgba(180,175,167,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 3)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#dfd8cc'
  ctx.fillRect(0, 0, 256, 256)
  for (let y = 0; y < 256; y += 3) {
    for (let x = 0; x < 256; x += 3) {
      const d = (Math.random() - 0.5) * 18
      ctx.fillStyle = `rgb(${220 + d},${213 + d},${201 + d})`
      ctx.fillRect(x, y, 2, 2)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 6)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function makeCinemaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 360
  const ctx = c.getContext('2d')!
  const g = ctx.createLinearGradient(0, 0, 0, 360)
  g.addColorStop(0, '#132642')
  g.addColorStop(0.55, '#2b5876')
  g.addColorStop(0.75, '#d68c59')
  g.addColorStop(1, '#1d1c24')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 640, 360)
  ctx.fillStyle = '#1b283d'
  ctx.beginPath()
  ctx.moveTo(120, 310)
  ctx.lineTo(295, 130)
  ctx.lineTo(345, 130)
  ctx.lineTo(520, 310)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#e8eef5'
  ctx.beginPath()
  ctx.moveTo(260, 166)
  ctx.lineTo(295, 130)
  ctx.lineTo(345, 130)
  ctx.lineTo(380, 166)
  ctx.lineTo(350, 155)
  ctx.lineTo(320, 170)
  ctx.lineTo(290, 155)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.88)'
  ctx.font = '600 18px -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('HOME CINEMA · ATELIER DES MIYABI', 320, 338)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createMaterials(overrides?: Record<string, TourMaterialOverride>) {
  const walnutTex = makeWalnutTexture()
  const greigeTileTex = makeGreigeTileTexture()
  const microcementTex = makeMicrocementTexture()
  const rugTex = makeRugTexture()
  const cinemaTex = makeCinemaTexture()

  const ledWarm = new THREE.MeshStandardMaterial({
    color: 0xffd296, emissive: 0xffb866, emissiveIntensity: 0.65, roughness: 0.4,
  })
  const tvOff = new THREE.MeshPhysicalMaterial({
    color: 0x0b0c0f, roughness: 0.12, metalness: 0.12, clearcoat: 0.85, clearcoatRoughness: 0.1,
  })
  const screenOn = new THREE.MeshStandardMaterial({
    map: cinemaTex, emissiveMap: cinemaTex, emissive: 0xffffff, emissiveIntensity: 0.88, roughness: 0.5,
  })

  const finish = (key: keyof typeof finishes) => {
    const { color, roughness } = finishes[key]
    return new THREE.MeshStandardMaterial({ color, roughness })
  }
  const mats: Record<string, THREE.Material> = {

    brass: new THREE.MeshStandardMaterial({ color: 0xccac7c, roughness: 0.34, metalness: .65 }),
    amber: new THREE.MeshStandardMaterial({ color: 0x6a3322, roughness: .26 }),
    terracotta: new THREE.MeshStandardMaterial({ color: 0xbb6743, roughness: .43 }),
    joint: new THREE.MeshStandardMaterial({ color: 0x574b3d, roughness: .88 }),
    displayGlass: new THREE.MeshStandardMaterial({ color: 0xbdb4aa, roughness: .12, transparent: true, opacity: .13, depthWrite: false }),
    basin: new THREE.MeshStandardMaterial({ color: 0xd6cfc6, roughness: .28 }),
    wallCream: finish('wallCream'),
    wallCut: new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.9 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf5f2ec, roughness: 0.92, side: THREE.DoubleSide }),
    floorTile: new THREE.MeshStandardMaterial({ map: greigeTileTex, roughness: 0.44, metalness: 0.04 }),
    microcement: new THREE.MeshStandardMaterial({ map: microcementTex, roughness: 0.6 }),
    walnut: new THREE.MeshStandardMaterial({ map: walnutTex, bumpMap: walnutTex, bumpScale: 0.001, roughness: 0.49 }),
    oakCounter: new THREE.MeshStandardMaterial({ color: 0xc29e74, roughness: 0.45 }),
    cabCream: finish('cabCream'),
    lightGrayCab: new THREE.MeshStandardMaterial({ color: 0xb2b0ac, roughness: 0.38 }),
    charcoal: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.34, metalness: 0.28 }),
    throw: new THREE.MeshStandardMaterial({ color: 0x35312f, roughness: 0.96 }),
    sofaLeather: new THREE.MeshPhysicalMaterial({ color: 0x272422, roughness: 0.57, metalness: 0, clearcoat: 0.08, clearcoatRoughness: 0.32 }),
    sofaCream: new THREE.MeshStandardMaterial({ color: 0xe3dcd1, roughness: 0.88 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf8f8f6, roughness: 0.12, clearcoat: 0.5 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xded9cf, roughness: 0.11, metalness: 0.57 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdbeaf0, roughness: 0.06, transmission: 0.78, transparent: true, opacity: 0.38 }),
    smokedGlass: new THREE.MeshPhysicalMaterial({ color: 0x3b2e24, roughness: 0.1, transparent: true, opacity: 0.55 }),
    flutedGlass: new THREE.MeshPhysicalMaterial({ color: 0xe6edf0, roughness: 0.28, metalness: 0.05, transmission: 0.58, transparent: true, opacity: 0.62, thickness: 0.04 }),
    rug: new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.96 }),
    bedSheet: finish('bedSheet'),
    bedDuvet: new THREE.MeshStandardMaterial({ color: 0xc2b39f, roughness: 0.9 }),
    pillowSand: finish('pillowSand'),
    fridgeSteel: new THREE.MeshStandardMaterial({ color: 0x3d3f44, roughness: 0.28, metalness: 0.72 }),
    hosSilver: new THREE.MeshStandardMaterial({ color: 0x9b9e99, roughness: 0.34, metalness: 0.65 }),
    blackGold: new THREE.MeshStandardMaterial({ color: 0x262018, roughness: 0.28, metalness: 0.78 }),
    doorWhite: finish('doorWhite'),
    curtain: new THREE.MeshStandardMaterial({ color: 0xfffcf4, emissive: 0xfff5e6, emissiveIntensity: .38, roughness: 0.88, transparent: true, depthWrite: false, opacity: 0.83, side: THREE.DoubleSide }),
    curtainLinen: new THREE.MeshStandardMaterial({ color: 0xc9beae, roughness: 0.9, side: THREE.DoubleSide }),
    ledWarm,
    tvOff,
    screenOn,
    book: new THREE.MeshStandardMaterial({ color: 0xded7cb, roughness: 0.68 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x6e5038, roughness: 0.35, metalness: 0.45 }),
  }

  for (const [key, spec] of Object.entries(overrides ?? {})) {
    mats[key] = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.color),
      roughness: spec.roughness ?? 0.6,
      metalness: spec.metalness ?? 0,
      transparent: spec.transparent ?? false,
      opacity: spec.opacity ?? 1,
      emissive: spec.emissive ? new THREE.Color(spec.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: spec.emissiveIntensity ?? 0,
    })
  }
  return { mats, ledWarm, tvOff, screenOn }
}

// =====================================================================
// Builder
// =====================================================================

export function buildProceduralScene(geometry: TourProceduralGeometry, furniture = new Map<string, THREE.Group>()): ProceduralSceneResult {
  const scale = (geometry.units ?? 'mm') === 'mm' ? 1 / 1000 : 1
  const toM = (v: number) => v * scale
  const ceilH = geometry.ceilingHeight ?? ((geometry.units ?? 'mm') === 'mm' ? 2700 : 2.7)

  const { mats, ledWarm, tvOff, screenOn } = createMaterials(geometry.materials)
  if (!mats.stone && geometry.shared.some(p => p.type === 'box' && p.mat === 'stone')) mats.stone = diningStone()
  const getMat = (name?: string) => (name && mats[name]) || mats.wallCream

  const root = new THREE.Group()
  root.name = 'ProceduralRoot'
  const clickableMeshes: THREE.Object3D[] = []
  const doors: DoorAnim[] = []
  const curtains: CurtainAnim[] = []
  const slidingPanels: SlidingPanelAnim[] = []
  const drawers: DrawerAnim[] = []
  const screens: ScreenControl[] = []

  const mirrors: Reflector[] = []
  const showerGlass: ProceduralSceneResult['showerGlass'] = []
  const shell: THREE.Mesh[] = []
  const solids: THREE.Box3[] = []
  const strips: THREE.Box3[] = []
  const addBox = (
    parent: THREE.Object3D,
    x1: number, d1: number, x2: number, d2: number, z1: number, z2: number,
    mat: THREE.Material,
    opts: { round?: number; roundSegs?: number; arch?: boolean; cutTop?: boolean; rotX?: number; rotY?: number; rotZ?: number; castShadow?: boolean; receiveShadow?: boolean; povId?: string; name?: string } = {},
  ) => {
    const sx = toM(Math.abs(x2 - x1))
    const sy = toM(Math.abs(z2 - z1))
    const sz = toM(Math.abs(d2 - d1))
    if (sx <= 0 || sy <= 0 || sz <= 0) return
    const alongX = sx < sz
    const makeArchShape = (w: number, h: number) => {
      const r = Math.min(w / 2, h * 0.49)
      const s = new THREE.Shape()
      s.moveTo(-w / 2, -h / 2)
      s.lineTo(w / 2, -h / 2)
      s.lineTo(w / 2, h / 2 - r)
      s.absarc(0, h / 2 - r, r, 0, Math.PI, false)
      s.closePath()
      return s
    }
    const detail = geometry.edgeShading && (parent === root || parent.userData.cutaway)
    const shade = detail && Math.max(sx,sy,sz) > .48 && !opts.round && !opts.arch && !mat.transparent && mat !== ledWarm
    const steps = (s: number) => shade ? Math.min(48, Math.ceil(s / .115)) : 1
    const geo = opts.arch
      ? (() => {
          const g = new THREE.ExtrudeGeometry(makeArchShape(alongX ? sz : sx, sy), { depth: alongX ? sx : sz, bevelEnabled: false, curveSegments: 48 })
          g.center()
          if (alongX) g.rotateY(Math.PI / 2)
          return g
        })()
      : mat === mats.stone && opts.round
        ? roundedSlab(sx, sy, sz, toM(opts.round))
        : opts.round
          ? new RoundedBoxGeometry(sx, sy, sz, opts.roundSegs ?? 3, Math.min(toM(opts.round), sx * 0.45, sy * 0.45, sz * 0.45))
          : new THREE.BoxGeometry(sx, sy, sz, steps(sx), steps(sy), steps(sz))
    // Continuous floor joints across adjacent slabs. Anchor veneer to each face.
    if (mat === mats.floorTile || mat === mats.walnut) {
      const { position, normal, uv } = geo.attributes
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        if (mat === mats.floorTile) {
          const top = Math.abs(normal.getY(i)) > 0.5
          const worldX = x + toM((x1 + x2) / 2)
          const worldZ = z + toM((d1 + d2) / 2)
          const worldY = y + toM((z1 + z2) / 2)
          uv.setXY(i, (Math.abs(normal.getX(i)) > 0.5 ? worldZ : worldX) / 0.8, (top ? worldZ : worldY) / 0.8)
        } else {
          const top = Math.abs(normal.getY(i)) > 0.5
          const horizontal = Math.abs(normal.getX(i)) > 0.5 ? z : x
          uv.setXY(i, (top ? (sx > sz ? z : x) : horizontal) / 0.85, (top ? (sx > sz ? x : z) : y) / 2.4)
        }
      }
    }
    const material = opts.cutTop ? [mat, mat, mats.wallCut, mat, mat, mat] : mat
    const mesh = new THREE.Mesh(geo, material)
    mesh.position.set(toM((x1 + x2) / 2), toM((z1 + z2) / 2), toM((d1 + d2) / 2))
    mesh.castShadow = opts.castShadow !== false
    mesh.receiveShadow = opts.receiveShadow !== false
    if (opts.rotX) mesh.rotation.x = THREE.MathUtils.degToRad(opts.rotX)
    if (opts.rotY) mesh.rotation.y = THREE.MathUtils.degToRad(opts.rotY)
    if (opts.rotZ) mesh.rotation.z = THREE.MathUtils.degToRad(opts.rotZ)
    if (opts.name) mesh.name = opts.name
    if (opts.povId) { mesh.userData.povId = opts.povId; clickableMeshes.push(mesh) }
    parent.add(mesh)
    if (mat === mats.mirror && geometry.liveMirrors) {
      const w = alongX ? sz : sx
      const reflGeo = opts.arch ? new THREE.ShapeGeometry(makeArchShape(w, sy), 48) : new THREE.PlaneGeometry(w, sy)
      const mirror = new Reflector(reflGeo, {
        color: 0x99938e, textureWidth: 512, textureHeight: 512, clipBias: .002, multisample: 0,
      })
      // Reflection cameras stay on layer 0 to prevent nested reflections.
      mirror.layers.set(1)
      mirror.rotation.y = alongX ? Math.PI / 2 : Math.PI
      mirror.position.copy(mesh.position)
      if (alongX) mirror.position.x += sx/2 + .001
      else mirror.position.z -= sz/2 + .001
      parent.add(mirror)
      mirrors.push(mirror)
    }
    if (shade) shell.push(mesh)
    if (detail && (mat === ledWarm || (!mat.transparent && Math.max(sx, sy, sz) > .42 && Math.min(sx,sy,sz) > .024))) {
      const bounds = new THREE.Box3().setFromObject(mesh)
      if (mat === ledWarm) strips.push(bounds)
      else solids.push(bounds)
    }
  }

  const addPrimitive = (parent: THREE.Object3D, p: TourPrimitive) => {
    if (p.type === 'box') {
      const [x1, d1, x2, d2, z1, z2] = p.bounds
      if (p.mat === 'showerGlass') {
        const dx = Math.abs(x2 - x1), dd = Math.abs(d2 - d1)
        const center = new THREE.Vector3(x1 + x2, z1 + z2, d1 + d2).multiplyScalar(scale / 2)
        const panel = createShowerGlass(toM(Math.max(dx, dd)), toM(Math.abs(z2 - z1)), center, dx < dd ? 'x' : 'z')
        parent.add(panel.pane)
        showerGlass.push(panel)
        return
      }
      addBox(parent, x1, d1, x2, d2, z1, z2, getMat(p.mat), p)
      return
    }
    if (p.type === 'cyl') {
      const h = toM(Math.abs(p.z2 - p.z1))
      const rBot = toM(p.r)
      const rTop = p.rTop !== undefined ? toM(p.rTop) : rBot
      if (h <= 0 || rBot <= 0) return
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, p.segs ?? 32), getMat(p.mat))
      mesh.position.set(toM(p.cx), toM((p.z1 + p.z2) / 2), toM(p.cd))
      mesh.castShadow = p.castShadow !== false
      mesh.receiveShadow = p.receiveShadow !== false
      if (p.rotX) mesh.rotation.x = THREE.MathUtils.degToRad(p.rotX)
      if (p.rotY) mesh.rotation.y = THREE.MathUtils.degToRad(p.rotY)
      if (p.rotZ) mesh.rotation.z = THREE.MathUtils.degToRad(p.rotZ)
      if (p.name) mesh.name = p.name
      if (p.povId) { mesh.userData.povId = p.povId; clickableMeshes.push(mesh) }
      parent.add(mesh)
      return
    }
    if (p.type === 'window') {
      const [x1, d1, x2, d2] = p.bounds
      const ft = (geometry.units ?? 'mm') === 'mm' ? 45 : 0.045
      const bar = (geometry.units ?? 'mm') === 'mm' ? 16 : 0.016
      const mull = (geometry.units ?? 'mm') === 'mm' ? 18 : 0.018
      const glassT = (geometry.units ?? 'mm') === 'mm' ? 6 : 0.006
      const transomZ = p.headZ - Math.min((geometry.units ?? 'mm') === 'mm' ? 420 : 0.42, (p.headZ - p.sillZ) * 0.26)
      addBox(parent, x1, d1, x2, d2, 0, p.sillZ, mats.wallCream)
      addBox(parent, x1, d1, x2, d2, p.headZ, ceilH, mats.wallCream, { cutTop: true })
      addBox(parent, x1, d1, x2, d2, p.sillZ, p.sillZ + ft, mats.hosSilver)
      addBox(parent, x1, d1, x2, d2, p.headZ - ft, p.headZ, mats.hosSilver)
      addBox(parent, x1, d1, x2, d2, transomZ - bar, transomZ + bar, mats.hosSilver)
      const mx = (x1 + x2) / 2
      const md = (d1 + d2) / 2
      if (p.orient === 'H') {
        addBox(parent, x1, d1, x1 + ft, d2, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, x2 - ft, d1, x2, d2, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, mx - mull, d1 + mull, mx + mull, d2 - mull, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, x1 + ft, md - glassT, x2 - ft, md + glassT, p.sillZ + ft, p.headZ - ft, mats.glass, { castShadow: false })
      } else {
        addBox(parent, x1, d1, x2, d1 + ft, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, x1, d2 - ft, x2, d2, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, x1 + mull, md - mull, x2 - mull, md + mull, p.sillZ + ft, p.headZ - ft, mats.hosSilver)
        addBox(parent, mx - glassT, d1 + ft, mx + glassT, d2 - ft, p.sillZ + ft, p.headZ - ft, mats.glass, { castShadow: false })
      }
      return
    }
    if (p.type === 'door') {
      const pivot = new THREE.Group()
      pivot.position.set(toM(p.hx), toM(p.z1 ?? 0), toM(p.hd))
      const leaf = new THREE.Mesh(new RoundedBoxGeometry(toM(p.width), toM(p.height), toM(p.thick), 2, 0.004), getMat(p.mat))
      leaf.position.set(toM(p.width / 2), toM(p.height / 2), 0)
      leaf.castShadow = true
      leaf.receiveShadow = true
      pivot.add(leaf)
      if (p.mat === 'mirror' && geometry.liveMirrors) {
        const flipped = Math.abs(p.closedAngle) > 90
        const refl = new Reflector(new THREE.PlaneGeometry(toM(p.width) - 0.008, toM(p.height) - 0.008), {
          color: 0x99938e, textureWidth: 512, textureHeight: 512, clipBias: .002, multisample: 0,
        })
        refl.layers.set(1)
        refl.rotation.y = flipped ? 0 : Math.PI
        refl.position.set(toM(p.width / 2), toM(p.height / 2), (flipped ? 1 : -1) * (toM(p.thick) / 2 + 0.001))
        pivot.add(refl)
        mirrors.push(refl)
      }
      if (p.handle !== false) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.07), mats.charcoal)
        handle.position.set(toM(p.width) - 0.09, 1.0, 0)
        pivot.add(handle)
      }
      const open = THREE.MathUtils.degToRad(p.openAngle)
      const closed = THREE.MathUtils.degToRad(p.closedAngle)
      pivot.rotation.y = open
      parent.add(pivot)
      doors.push({ pivot, closed, open, toggleId: p.toggleId ?? 'doors' })
      return
    }
    if (p.type === 'drawer') {
      const [x1, d1, x2, d2, z1, z2] = p.bounds
      const g = new THREE.Group()
      const w = x2 - x1
      const depth = d2 - d1
      const ft = Math.min(18, depth * 0.2)
      const wt = 10
      const frontMat = getMat(p.mat)
      const boxMat = getMat(p.boxMat ?? 'cabCream')
      const handleMat = getMat(p.handleMat ?? 'bronze')
      // Drawer front panel
      addBox(g, x1, d2 - ft, x2, d2, z1, z2, frontMat, { round: 2 })
      // Slim pull bar near top of front face
      const hw = Math.min(86, w * 0.42)
      const hx1 = (x1 + x2 - hw) / 2
      addBox(g, hx1, d2, hx1 + hw, d2 + 7, z2 - 28, z2 - 19, handleMat, { round: 2 })
      // Shallow inner drawer box (bottom, back, left, right)
      const ix1 = x1 + 4, ix2 = x2 - 4, iz1 = z1 + 6, iz2 = z2 - 22
      addBox(g, ix1, d1, ix2, d2 - ft, iz1, iz1 + wt, boxMat)
      addBox(g, ix1, d1, ix2, d1 + wt, iz1 + wt, iz2, boxMat)
      addBox(g, ix1, d1 + wt, ix1 + wt, d2 - ft, iz1 + wt, iz2, boxMat)
      addBox(g, ix2 - wt, d1 + wt, ix2, d2 - ft, iz1 + wt, iz2, boxMat)
      // Optional inner organizer dividers & folded socks/underwear items
      const cols = p.dividers ?? 0
      if (cols > 1) {
        const innerW = (ix2 - wt) - (ix1 + wt)
        const innerD = (d2 - ft) - (d1 + wt)
        const divH = Math.min(iz2 - 8, iz1 + wt + 75)
        for (let c = 1; c < cols; c++) {
          const dx = ix1 + wt + (innerW * c) / cols
          addBox(g, dx - 3, d1 + wt, dx + 3, d2 - ft, iz1 + wt, divH, boxMat)
        }
        const midD = d1 + wt + innerD / 2
        addBox(g, ix1 + wt, midD - 3, ix2 - wt, midD + 3, iz1 + wt, divH, boxMat)
        const cellMats = ['bedSheet', 'pillowSand', 'cabCream', 'charcoal']
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < 2; r++) {
            const cx1 = ix1 + wt + (innerW * c) / cols + 7
            const cx2 = ix1 + wt + (innerW * (c + 1)) / cols - 7
            const cd1 = d1 + wt + (innerD * r) / 2 + 8
            const cd2 = d1 + wt + (innerD * (r + 1)) / 2 - 8
            addBox(g, cx1, cd1, cx2, cd2, iz1 + wt + 2, divH - 6, getMat(cellMats[(c + r * 2) % cellMats.length]), { round: 8 })
          }
        }
      }
      const openZ = toM(p.pullD)
      g.position.z = openZ
      parent.add(g)
      drawers.push({ group: g, openZ, closedZ: 0, toggleId: p.toggleId ?? 'cabinets' })
      return
    }
    if (p.type === 'curtain') {
      const g = new THREE.Group()
      const width = toM(p.x2 - p.x1)
      const height = toM(p.z2 - p.z1)
      const waves = p.waves ?? 5
      const geo = new THREE.PlaneGeometry(width, height, waves * 12, 14)
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const tx = (pos.getX(i) + width / 2) / width
        const ty = pos.getY(i)/height
        const phase = tx * waves * Math.PI * 2 + .34 * Math.sin(tx * 31 + ty * 3)
        pos.setZ(i, (.024 - ty*.009) * Math.sin(phase) + .004 * Math.sin(2*phase))
        pos.setY(i, pos.getY(i) + .009 * Math.cos(phase) * (.5-ty))
      }
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, getMat(p.mat ?? 'curtain'))
      mesh.position.set(width / 2, height / 2 + toM(p.z1), 0)
      g.add(mesh)
      g.position.set(toM(p.x1), 0, toM(p.d))
      parent.add(g)
      curtains.push({ group: g, openScale: p.openScale ?? 1.0, closedScale: p.closedScale ?? 3.1, toggleId: p.toggleId ?? 'curtains' })
      return
    }
    if (p.type === 'slidingPanel') {
      const g = new THREE.Group()
      const hw = p.width / 2
      const h = p.height ?? (ceilH - ((geometry.units ?? 'mm') === 'mm' ? 35 : 0.035))
      const frame = (geometry.units ?? 'mm') === 'mm' ? 26 : 0.026
      const thick = (geometry.units ?? 'mm') === 'mm' ? 14 : 0.014
      const bar = (geometry.units ?? 'mm') === 'mm' ? 30 : 0.03
      addBox(g, -hw, -thick, -hw + frame, thick, 0, h, mats.charcoal)
      addBox(g, hw - frame, -thick, hw, thick, 0, h, mats.charcoal)
      addBox(g, -hw, -thick, hw, thick, h - bar, h, mats.charcoal)
      addBox(g, -hw, -thick, hw, thick, 0, bar, mats.charcoal)
      addBox(g, -hw + frame, -thick * 0.35, hw - frame, thick * 0.35, bar, h - bar, mats.flutedGlass, { castShadow: false })
      const step = (geometry.units ?? 'mm') === 'mm' ? 75 : 0.075
      const rib = (geometry.units ?? 'mm') === 'mm' ? 5 : 0.005
      const inset = (geometry.units ?? 'mm') === 'mm' ? 90 : 0.09
      for (let rx = -hw + inset; rx < hw - inset * 0.55; rx += step) {
        addBox(g, rx, -thick * 0.5, rx + rib, thick * 0.5, bar + rib, h - bar - rib, mats.glass, { castShadow: false })
      }
      g.position.set(toM(p.openX), 0, toM(p.z))
      parent.add(g)
      if (p.closedX !== undefined) {
        slidingPanels.push({ group: g, openX: toM(p.openX), closedX: toM(p.closedX), toggleId: p.toggleId ?? 'planB_door' })
      }
      return
    }
    if (p.type === 'screen') {
      const g = new THREE.Group()
      g.position.set(toM(p.pos[0]), toM(p.pos[2]), toM(p.pos[1]))
      const w = toM(p.width)
      const h = toM(p.height)
      let ledMat: THREE.MeshBasicMaterial | null = null
      if (p.frame !== false) {
        const border = new THREE.Mesh(new THREE.BoxGeometry(0.035, h + 0.06, w + 0.06), mats.charcoal)
        border.position.set(0, h / 2 + 0.03, 0)
        g.add(border)
        ledMat = new THREE.MeshBasicMaterial({ color: 0x38d975 })
        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.014), ledMat)
        dot.position.set(-0.021, 0.015, w / 2 - 0.04)
        g.add(dot)
      }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenOn)
      mesh.rotation.y = THREE.MathUtils.degToRad(p.rotY ?? -90)
      mesh.position.set(p.frame !== false ? -0.02 : 0, p.frame !== false ? h / 2 + 0.03 : h / 2, 0)
      g.add(mesh)
      parent.add(g)
      if (p.toggleId) screens.push({ mesh, ledMat, toggleId: p.toggleId })
    }
  }

  // Instances share geometry and materials. Rebind finishes so the editor
  // controls imported textiles and the procedural joinery together.
  const fabrics = new Map<string, THREE.Material>()
  for (const item of geometry.furnishings ?? []) {
    const instance = furniture.get(item.model)?.clone()
    if (!instance) continue
    instance.position.set(...item.position).multiplyScalar(scale)
    instance.rotation.y = THREE.MathUtils.degToRad(item.yaw ?? 0)
    instance.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return
      const id = obj.material.name
      let material = fabrics.get(id)
      if (!material) {
        material = getMat(id).clone()
        material.vertexColors = true
        material.side = THREE.DoubleSide
        fabrics.set(id, material)
      }
      obj.material = material
      obj.castShadow = obj.receiveShadow = true
      if (item.povId) {
        obj.userData.povId = item.povId
        clickableMeshes.push(obj)
      }
    })
    root.add(instance)
  }

  if (Array.isArray(geometry.contacts) && geometry.contacts.length) {
    const material = createContactMaterial()
    for (const contact of geometry.contacts) {
      if (!Array.isArray(contact) || contact.length !== 5 || !contact.every(Number.isFinite)) continue
      const [x, d, h, w, l] = contact.map(toM)
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w, l), material)
      shadow.rotation.x = -Math.PI / 2
      shadow.position.set(x, h, d)
      root.add(shadow)
    }
  }

  geometry.shared.forEach((p) => {
    if (!p.cutaway) return addPrimitive(root, p)
    const side = new THREE.Group()
    side.userData.cutaway = p.cutaway
    root.add(side)
    addPrimitive(side, p)
  })

  // Backwards compatibility for legacy saved tours that still store plan geometry under geometry.groups
  const legacyGroups = (geometry as { groups?: Record<string, TourPrimitive[]> }).groups
  if (legacyGroups && typeof legacyGroups === 'object') {
    const fallback = legacyGroups.A ?? Object.values(legacyGroups)[0]
    if (Array.isArray(fallback)) fallback.forEach((p) => addPrimitive(root, p))
  }

  let ceilingGroup: THREE.Group | null = null
  if (geometry.ceiling?.length) {
    ceilingGroup = new THREE.Group()
    ceilingGroup.name = 'ProceduralCeiling'
    geometry.ceiling.forEach((p) => addPrimitive(ceilingGroup!, p))
    root.add(ceilingGroup)
  }

  if (shell.length) shadeShell(root, shell, solids, strips)
  return {
    root,
    mirrors,
    showerGlass,
    ceilingGroup,
    clickableMeshes,
    doors,
    curtains,
    slidingPanels,
    drawers,
    screens,
    screenOnMat: screenOn,
    tvOffMat: tvOff,
    ledWarmMat: ledWarm,
  }
}
