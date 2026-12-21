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

export interface ScreenControl {
  mesh: THREE.Mesh
  ledMat: THREE.MeshBasicMaterial | null
  toggleId: string
}

export interface ProceduralSceneResult {
  root: THREE.Group
  ceilingGroup: THREE.Group | null
  clickableMeshes: THREE.Object3D[]
  doors: DoorAnim[]
  curtains: CurtainAnim[]
  slidingPanels: SlidingPanelAnim[]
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
  ctx.fillStyle = '#472f21'
  ctx.fillRect(0, 0, 512, 512)
  for (let x = 0; x < 512; x += 2) {
    const v = Math.sin(x * 0.08) * 10 + Math.sin(x * 0.27) * 5 + (Math.random() - 0.5) * 9
    const r = Math.max(30, Math.min(108, 70 + v))
    const g = Math.max(20, Math.min(76, 46 + v * 0.68))
    const b = Math.max(12, Math.min(54, 32 + v * 0.48))
    ctx.fillStyle = `rgb(${r},${g},${b})`
    ctx.fillRect(x, 0, 2, 512)
  }
  ctx.globalAlpha = 0.09
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 ? '#23150d' : '#7b553d'
    ctx.fillRect(Math.random() * 512, 0, 1 + Math.random() * 2.5, 512)
  }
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
  tex.repeat.set(8, 8)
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

  const mats: Record<string, THREE.Material> = {
    wallCream: new THREE.MeshStandardMaterial({ color: 0xf1ece3, roughness: 0.86 }),
    wallCut: new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.9 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf5f2ec, roughness: 0.92, side: THREE.DoubleSide }),
    floorTile: new THREE.MeshStandardMaterial({ map: greigeTileTex, roughness: 0.44, metalness: 0.04 }),
    microcement: new THREE.MeshStandardMaterial({ map: microcementTex, roughness: 0.6 }),
    walnut: new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.36, metalness: 0.05 }),
    oakCounter: new THREE.MeshStandardMaterial({ color: 0xc29e74, roughness: 0.45 }),
    cabCream: new THREE.MeshStandardMaterial({ color: 0xf0ece4, roughness: 0.34 }),
    lightGrayCab: new THREE.MeshStandardMaterial({ color: 0xb2b0ac, roughness: 0.38 }),
    charcoal: new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.34, metalness: 0.28 }),
    sofaLeather: new THREE.MeshPhysicalMaterial({ color: 0x1f2024, roughness: 0.32, metalness: 0.06, clearcoat: 0.22, clearcoatRoughness: 0.32 }),
    sofaCream: new THREE.MeshStandardMaterial({ color: 0xe3dcd1, roughness: 0.88 }),
    ceramic: new THREE.MeshPhysicalMaterial({ color: 0xf8f8f6, roughness: 0.12, clearcoat: 0.5 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xe2eaef, roughness: 0.04, metalness: 0.96 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdbeaf0, roughness: 0.06, transmission: 0.78, transparent: true, opacity: 0.38 }),
    smokedGlass: new THREE.MeshPhysicalMaterial({ color: 0x3b2e24, roughness: 0.1, transparent: true, opacity: 0.55 }),
    flutedGlass: new THREE.MeshPhysicalMaterial({ color: 0xe6edf0, roughness: 0.28, metalness: 0.05, transmission: 0.58, transparent: true, opacity: 0.62, thickness: 0.04 }),
    rug: new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.96 }),
    bedSheet: new THREE.MeshStandardMaterial({ color: 0xf2ede4, roughness: 0.86 }),
    bedDuvet: new THREE.MeshStandardMaterial({ color: 0xc2b39f, roughness: 0.9 }),
    pillowSand: new THREE.MeshStandardMaterial({ color: 0xd2c3ae, roughness: 0.88 }),
    fridgeSteel: new THREE.MeshStandardMaterial({ color: 0x3d3f44, roughness: 0.28, metalness: 0.72 }),
    hosSilver: new THREE.MeshStandardMaterial({ color: 0x9b9e99, roughness: 0.34, metalness: 0.65 }),
    blackGold: new THREE.MeshStandardMaterial({ color: 0x262018, roughness: 0.28, metalness: 0.78 }),
    doorWhite: new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.36 }),
    curtain: new THREE.MeshStandardMaterial({ color: 0xf8f6f2, roughness: 0.88, transparent: true, opacity: 0.74, side: THREE.DoubleSide }),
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

export function buildProceduralScene(geometry: TourProceduralGeometry): ProceduralSceneResult {
  const scale = (geometry.units ?? 'mm') === 'mm' ? 1 / 1000 : 1
  const toM = (v: number) => v * scale
  const ceilH = geometry.ceilingHeight ?? ((geometry.units ?? 'mm') === 'mm' ? 2700 : 2.7)

  const { mats, ledWarm, tvOff, screenOn } = createMaterials(geometry.materials)
  const getMat = (name?: string) => (name && mats[name]) || mats.wallCream

  const root = new THREE.Group()
  root.name = 'ProceduralRoot'
  const clickableMeshes: THREE.Object3D[] = []
  const doors: DoorAnim[] = []
  const curtains: CurtainAnim[] = []
  const slidingPanels: SlidingPanelAnim[] = []
  const screens: ScreenControl[] = []

  const addBox = (
    parent: THREE.Object3D,
    x1: number, d1: number, x2: number, d2: number, z1: number, z2: number,
    mat: THREE.Material,
    opts: { round?: number; roundSegs?: number; cutTop?: boolean; rotX?: number; rotY?: number; rotZ?: number; castShadow?: boolean; receiveShadow?: boolean; povId?: string; name?: string } = {},
  ) => {
    const sx = toM(Math.abs(x2 - x1))
    const sy = toM(Math.abs(z2 - z1))
    const sz = toM(Math.abs(d2 - d1))
    if (sx <= 0 || sy <= 0 || sz <= 0) return
    const geo = opts.round
      ? new RoundedBoxGeometry(sx, sy, sz, opts.roundSegs ?? 3, Math.min(toM(opts.round), sx * 0.45, sy * 0.45, sz * 0.45))
      : new THREE.BoxGeometry(sx, sy, sz)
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
  }

  const addPrimitive = (parent: THREE.Object3D, p: TourPrimitive) => {
    if (p.type === 'box') {
      const [x1, d1, x2, d2, z1, z2] = p.bounds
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
      pivot.position.set(toM(p.hx), 0, toM(p.hd))
      const leaf = new THREE.Mesh(new RoundedBoxGeometry(toM(p.width), toM(p.height), toM(p.thick), 2, 0.004), getMat(p.mat))
      leaf.position.set(toM(p.width / 2), toM(p.height / 2), 0)
      leaf.castShadow = true
      leaf.receiveShadow = true
      pivot.add(leaf)
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.07), mats.charcoal)
      handle.position.set(toM(p.width) - 0.09, 1.0, 0)
      pivot.add(handle)
      const open = THREE.MathUtils.degToRad(p.openAngle)
      const closed = THREE.MathUtils.degToRad(p.closedAngle)
      pivot.rotation.y = open
      parent.add(pivot)
      doors.push({ pivot, closed, open, toggleId: p.toggleId ?? 'doors' })
      return
    }
    if (p.type === 'curtain') {
      const g = new THREE.Group()
      const width = toM(p.x2 - p.x1)
      const height = toM(p.z2 - p.z1)
      const waves = p.waves ?? 5
      const geo = new THREE.PlaneGeometry(width, height, waves * 8, 4)
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const tx = (pos.getX(i) + width / 2) / width
        pos.setZ(i, 0.025 * Math.sin(tx * waves * Math.PI * 2))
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

  geometry.shared.forEach((p) => addPrimitive(root, p))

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

  return {
    root,
    ceilingGroup,
    clickableMeshes,
    doors,
    curtains,
    slidingPanels,
    screens,
    screenOnMat: screenOn,
    tvOffMat: tvOff,
    ledWarmMat: ledWarm,
  }
}
