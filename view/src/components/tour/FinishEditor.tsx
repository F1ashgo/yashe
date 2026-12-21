import type { TourSceneConfig } from '../../types/tour'
import { finishes } from '../../utils/tourFinishes'

export default function FinishEditor({ config, update }: {
  config: TourSceneConfig
  update: (next: TourSceneConfig) => void
}) {
  const geometry = config.geometry
  if (!geometry || !Array.isArray(geometry.shared)) return null
  const used = new Set(geometry.shared.flatMap(p => p && typeof p === 'object' && 'mat' in p ? [p.mat] : []))
  if (geometry.furnishings?.length) {
    used.add('bedSheet')
    used.add('pillowSand')
  }
  const entries = Object.entries(finishes).filter(([key]) => used.has(key))
  if (!entries.length) return null
  return <details className="dash-tour-finishes">
    <summary>材质设置 · 同名材质同步更新</summary>
    {entries.map(([key, defaults]) => {
      const override = geometry.materials?.[key]
      const color = override?.color ?? defaults.color
      const roughness = override?.roughness ?? (override ? 0.6 : defaults.roughness)
      const change = (patch?: { color?: string; roughness?: number }) => {
        const materials = { ...geometry.materials }
        if (patch) materials[key] = { ...override, color, roughness, ...patch }
        else delete materials[key]
        update({ ...config, geometry: { ...geometry, materials } })
      }
      return <div key={key}>
        <label>{defaults.label} <input type="color" value={color} onChange={e => change({ color: e.target.value })} /></label>
        <label>粗糙度 <input type="range" min="0" max="1" step="0.01" value={roughness}
          onChange={e => change({ roughness: Number(e.target.value) })} /> {roughness}</label>
        <button type="button" className="dash-tour-btn" disabled={!override} onClick={() => change()}>恢复默认</button>
      </div>
    })}
  </details>
}
