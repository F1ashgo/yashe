import { PlaneGeometry, ShaderMaterial, Vector3 } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

// A single optical surface spans both sections. Opaque rails and hardware
// write depth first, so reflection is visible only where glass is exposed.
const glassShader = {
  name: 'ShowerGlass',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 eye;
    varying vec3 face;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.);
      eye = -view.xyz;
      face = normalMatrix * normal;
      projected = textureMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec4 projected;
    varying vec3 eye;
    varying vec3 face;
    void main() {
      float cosine = clamp(dot(normalize(eye), normalize(face)), 0., 1.);
      // Schlick reflectance of clear glass, accounting for both interfaces.
      float r = 0.04 + 0.96 * pow(1. - cosine, 5.);
      float reflection = 2. * r / (1. + r);
      vec3 reflected = texture2DProj(tDiffuse, projected).rgb;
      gl_FragColor = vec4(reflected, reflection);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // Absorb transmitted light independently of the reflected room.
      // Composite in the same colour space as the transparent render pass.
      float smoke = (1. - reflection) * 0.42;
      float opacity = reflection + smoke;
      vec3 tint = vec3(0.105, 0.125, 0.13);
      gl_FragColor = vec4((gl_FragColor.rgb * reflection + tint * smoke) / opacity, opacity);
    }`,
}

export function createShowerGlass(width: number, height: number, center: Vector3, normalAxis: 'x' | 'z') {
  const pane = new Reflector(new PlaneGeometry(width, height), {
    shader: glassShader, textureWidth: 768, textureHeight: 768, multisample: 0, clipBias: .001,
  })
  const material = pane.material as ShaderMaterial
  material.transparent = true
  material.depthWrite = false
  pane.layers.set(1)
  pane.position.copy(center)
  const faceCamera = (cameraPosition: Vector3) => {
    const positive = cameraPosition[normalAxis] >= center[normalAxis]
    pane.rotation.y = normalAxis === 'x' ? (positive ? Math.PI/2 : -Math.PI/2) : (positive ? 0 : Math.PI)
  }
  return { pane, faceCamera }
}
