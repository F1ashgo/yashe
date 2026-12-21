import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { TourFurnishing } from '../../../types/tour'
import type { Group } from 'three'

const catalog = import.meta.glob('../../../assets/furniture/*.glb', { query: '?url', import: 'default', eager: true })

function parseGlb(loader: GLTFLoader, buffer: ArrayBuffer): Promise<Group> {
  return new Promise((resolve, reject) => {
    loader.parse(buffer, '', (gltf) => resolve(gltf.scene), reject)
  })
}

export async function loadFurniture(
  items?: TourFurnishing[],
  loadAssetBuffer?: (assetKey: string) => Promise<ArrayBuffer>,
) {
  const models = new Map<string, Group>()
  if (!Array.isArray(items) || !items.length) return models
  const loader = new GLTFLoader()
  await Promise.all([...new Set(items.map(item => item.model))].map(async name => {
    const url = catalog[`../../../assets/furniture/${name}.glb`]
    if (typeof url === 'string') {
      models.set(name, (await loader.loadAsync(url)).scene)
      return
    }
    if (loadAssetBuffer && name.toLowerCase().endsWith('.glb')) {
      const buffer = await loadAssetBuffer(name)
      models.set(name, await parseGlb(loader, buffer))
      return
    }
    throw new Error(`Unknown furnishing: ${name}`)
  }))
  return models
}
