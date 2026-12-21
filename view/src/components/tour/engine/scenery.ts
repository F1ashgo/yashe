import * as THREE from 'three'
import type { LightingMode } from '../../../types/tour'

// Atmospheric backdrop only. Keep this out of floor-plan bounds and picking.
export function createHorizon(center: THREE.Vector3, radius: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 6, 64, 32),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, toneMapped: false }),
  )
  mesh.position.copy(center)
  function light(mode: LightingMode) {
    const colors = {
      day: ['#6896bc', '#f9f5e9', '#c3ced0', '#99adb0', '#748f88'],
      dusk: ['#615777', '#ffd4a1', '#bc9390', '#906f78', '#524e60'],
      night: ['#081020', '#475675', '#303f58', '#202c40', '#151e2c'],
    }[mode]
    const sky = ctx.createLinearGradient(0, 92, 0, 260)
    sky.addColorStop(0, colors[0])
    sky.addColorStop(1, colors[1])
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 2048, 512)
    for (let j = 0; j < 3; j++) {
      ctx.fillStyle = colors[j + 2]
      ctx.beginPath()
      ctx.moveTo(0, 512)
      for (let x = 0; x <= 2048; x++) {
        const t = x * Math.PI / 1024
        ctx.lineTo(x, 247 + 9 * j + 5 * Math.sin(7 * t + j * 2) + 3 * Math.sin(17 * t + j) + Math.sin(53 * t) + 0.5 * Math.sin(227 * t))
      }
      ctx.lineTo(2048, 512)
      ctx.fill()
    }
    texture.needsUpdate = true
  }
  return { mesh, light }
}

// Soft grounding for fixed furniture, independent of direct sun direction.
export function createContactMaterial() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0,0,0,0.45)')
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.25)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
}
