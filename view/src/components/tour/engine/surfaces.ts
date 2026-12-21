import * as THREE from 'three'

// Brown-grey stone with fine pale calcite veins, stable between plans.
export function diningStone() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const data = ctx.createImageData(512, 512)
  let seed = 13
  const values = Float32Array.from({ length: 65536 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  })
  const noise = (x: number, y: number) => {
    const a = Math.floor(x), b = Math.floor(y)
    const v = (i: number, j: number) => values[(i & 255) + 256 * (j & 255)]
    const mix = THREE.MathUtils.lerp
    return mix(mix(v(a,b), v(a+1,b), x-a), mix(v(a,b+1), v(a+1,b+1), x-a), y-b)
  }
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    let n = 0
    for (let i = 1; i <= 128; i *= 2) n += noise(x*i/72, y*i/112) / Math.pow(i, .69)
    const vein = Math.abs(Math.sin(x*.024 + y*.017 + 2.6*n))
    const d = 58*n + 77*Math.exp(-vein*26) + 24*noise(x,y)
    const offset = (y*512+x)*4
    data.data.set([110+d,94+d,81+d,255], offset)
  }
  ctx.putImageData(data,0,0)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({map, roughness: .39, bumpMap: map, bumpScale: .001})
}

// Sample static joinery on a sparse grid once at build time. This gives
// diffuse edge shading without a screen-space pass on phones.
export function shadeShell(root: THREE.Group, shell: THREE.Mesh[], solids: THREE.Box3[], strips: THREE.Box3[]) {
  root.updateMatrixWorld()
  const point = new THREE.Vector3()
  const shaded = new Map<THREE.Material, THREE.Material>()
  const tint = (m: THREE.Material) => {
    if (!shaded.has(m)) {
      const copy = m.clone()
      copy.vertexColors = true
      shaded.set(m, copy)
    }
    return shaded.get(m)!
  }
  for (const mesh of shell) {
    const bounds = new THREE.Box3().setFromObject(mesh)
    const reach = bounds.clone().expandByScalar(.55)
    const local = solids.filter(b => !b.equals(bounds) && b.intersectsBox(reach))
    const nearby = strips.filter(b => b.clone().expandByScalar(.65).intersectsBox(bounds))
    const { position } = mesh.geometry.attributes
    const color = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
      let distance = 1
      for (const box of local) {
        distance = Math.min(distance, box.distanceToPoint(point))
      }
      let light = 0
      for (const box of nearby) light = Math.max(light, Math.exp(-box.distanceToPoint(point) * 6))
      const base = 1 - .46 * Math.exp(-distance*8)
      color[3*i] = base + light*1.36
      color[3*i+1] = base + light*.64
      color[3*i+2] = base + light*.19
    }
    mesh.geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tint) : tint(mesh.material)
  }
}

// The stone's corner radius is independent of its much smaller edge bevel.
export function roundedSlab(width: number, thickness: number, depth: number, radius: number) {
  const bevel = Math.min(.004, thickness/4, radius/4)
  const x = width/2 - bevel, y = depth/2 - bevel
  const r = Math.min(radius, x, y)
  const outline = new THREE.Shape()
  outline.moveTo(-x+r, -y)
  outline.lineTo(x-r, -y)
  outline.absarc(x-r, -y+r, r, -Math.PI/2, 0, false)
  outline.lineTo(x, y-r)
  outline.absarc(x-r, y-r, r, 0, Math.PI/2, false)
  outline.lineTo(-x+r, y)
  outline.absarc(-x+r, y-r, r, Math.PI/2, Math.PI, false)
  outline.lineTo(-x, -y+r)
  outline.absarc(-x+r, -y+r, r, Math.PI, 1.5*Math.PI, false)
  const slab = new THREE.ExtrudeGeometry(outline, {
    depth: thickness - 2*bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8,
  })
  slab.center().rotateX(-Math.PI/2)
  const { position, uv } = slab.attributes
  for (let i=0; i<position.count; i++) uv.setXY(i, position.getX(i)/width+.5, position.getZ(i)/depth+.5)
  return slab
}
