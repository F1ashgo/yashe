import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LightingMode, SceneType, TourDetail } from '../../types/tour'
import { createTourAssetLoader, TourAuthExpiredError, type TourAssetLoader } from '../../utils/tourAssets'
import { collectImageAssetKeys } from '../../utils/validateTourConfig'
import { isWebGLAvailable, TourEngine, type EngineState } from './engine/TourEngine'
import { resolveRoomPhoto } from './photoResolver'
import './TourViewer.css'

export interface TourViewerProps {
  tour: TourDetail
  token: string
  onBack: () => void
  backLabel: string
  /** 401 时调用（跳转登录）；未提供时使用 onBack */
  onAuthExpired?: () => void
  /** 后台预览：显示草稿标记及缺失节点提示 */
  adminPreview?: boolean
}

type Phase =
  | { kind: 'loading'; loaded: number; total: number }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
  | { kind: 'auth' }

const LIGHTING: { mode: LightingMode; label: string }[] = [
  { mode: 'day', label: '☀️ 白天采光' },
  { mode: 'dusk', label: '🌇 黄昏' },
  { mode: 'night', label: '🌙 夜晚灯光' },
]

function TourViewer({ tour, token, onBack, backLabel, onAuthExpired, adminPreview }: TourViewerProps) {
  const config = tour.sceneConfig
  const canvasHost = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLCanvasElement>(null)
  const hotspotRefs = useRef<(HTMLButtonElement | null)[]>([])
  const engineRef = useRef<TourEngine | null>(null)
  const loaderRef = useRef<TourAssetLoader | null>(null)

  const [phase, setPhase] = useState<Phase>({ kind: 'loading', loaded: 0, total: 1 })
  const [ui, setUi] = useState<EngineState | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [missingNodes, setMissingNodes] = useState<string[]>([])
  const lightboxOpenRef = useRef(false)
  lightboxOpenRef.current = lightbox !== null

  // ---------- load assets + create engine ----------
  useEffect(() => {
    const host = canvasHost.current
    if (!host) return
    if (!isWebGLAvailable()) {
      setPhase({ kind: 'error', message: '您的浏览器不支持 WebGL，请使用最新版 Chrome / Edge / Safari 桌面浏览器。' })
      return
    }
    const sceneType = (tour.sceneType || 'glb') as SceneType
    const needsGlb = sceneType === 'glb' || sceneType === 'hybrid'
    if (needsGlb && !tour.modelAssetKey) {
      setPhase({ kind: 'error', message: '该方案尚未设置 3D 模型。' })
      return
    }
    if ((sceneType === 'procedural' || sceneType === 'hybrid') && !config.geometry?.shared?.length) {
      setPhase({ kind: 'error', message: '该程序化方案缺少 geometry.shared 几何定义。' })
      return
    }
    let cancelled = false
    const loader = createTourAssetLoader(tour.id, token)
    loaderRef.current = loader
    const imageKeys = collectImageAssetKeys(config)
    const total = Math.max(1, imageKeys.length + (needsGlb ? 1 : 0))
    let loaded = 0
    const tick = () => {
      loaded += 1
      if (!cancelled) setPhase({ kind: 'loading', loaded, total })
    }
    setPhase({ kind: 'loading', loaded: 0, total })

    // 一次性预加载全部素材，避免会话中途登录过期导致后续图片加载失败
    const imageTasks = imageKeys.map((key) =>
      loader.getImageUrl(key)
        .then((url) => [key, url] as const)
        .catch((err) => {
          if (err instanceof TourAuthExpiredError) throw err
          return null // 单张图片缺失不影响整体浏览
        })
        .finally(tick))
    const modelTask: Promise<ArrayBuffer | null> = needsGlb && tour.modelAssetKey
      ? loader.getArrayBuffer(tour.modelAssetKey).finally(tick)
      : Promise.resolve(null)

    Promise.all([modelTask, Promise.all(imageTasks)])
      .then(async ([buffer, entries]) => {
        if (cancelled) return
        const map: Record<string, string> = {}
        entries.forEach((e) => { if (e) map[e[0]] = e[1] })
        setImages(map)
        const engine = await TourEngine.create({
          container: host,
          config,
          sceneType,
          model: buffer,
          onState: (patch) => { if (!cancelled) setUi((prev) => (prev ? { ...prev, ...patch } : (patch as EngineState))) },
        })
        if (cancelled) {
          engine.dispose()
          return
        }
        engineRef.current = engine
        setUi(engine.getState())
        setMissingNodes([...engine.missingNodes])
        setPhase({ kind: 'ready' })
      })
      .catch((err) => {
        if (cancelled) return
        if (err instanceof TourAuthExpiredError) setPhase({ kind: 'auth' })
        else if (err instanceof DOMException && err.name === 'AbortError') return
        else {
          console.error('[TourViewer] failed to load tour', err)
          setPhase({ kind: 'error', message: '3D 方案加载失败，请稍后重试。' })
        }
      })

    return () => {
      cancelled = true
      engineRef.current?.dispose()
      engineRef.current = null
      loader.revokeAll()
      loaderRef.current = null
    }
  }, [tour.id, tour.sceneType, tour.modelAssetKey, token, config])

  // engine 就绪后绑定热点与小地图 DOM
  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setHotspotElements(hotspotRefs.current)
    engine.setMinimapCanvas(minimapRef.current)
    return () => engine.setMinimapCanvas(null)
  }, [phase.kind])

  // 锁定页面滚动 + Esc 关闭浮层
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (lightboxOpenRef.current) setLightbox(null)
      else setGalleryOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const engine = engineRef.current
  const currentPov = useMemo(() => {
    if (!ui) return null
    return config.povs[ui.room]?.find((p) => p.id === ui.povId) ?? null
  }, [config.povs, ui])
  const photo = useMemo(() => (ui
    ? resolveRoomPhoto(config, { room: ui.room, povId: ui.povId })
    : null), [config, ui])
  const photoUrl = photo ? images[photo.assetKey] : undefined
  const visibleToggles = config.toggles ?? []
  const gallery = config.gallerySections ?? []

  const handleAuth = useCallback(() => (onAuthExpired ?? onBack)(), [onAuthExpired, onBack])

  const padHandlers = (fwd: number, right: number) => ({
    onPointerDown: () => engine?.setPadMove(fwd, right),
    onPointerUp: () => engine?.setPadMove(0, 0),
    onPointerLeave: () => engine?.setPadMove(0, 0),
  })

  return (
    <div className="tv-root" role="application" aria-label={`${tour.title} 3D 互动方案`}>
      <div ref={canvasHost} className="tv-canvas-host" />

      {phase.kind !== 'ready' && (
        <div className="tv-overlay">
          <div className="tv-overlay__card tv-glass">
            {phase.kind === 'loading' && (
              <>
                <div className="tv-spinner" aria-hidden="true" />
                <p>正在加载 3D 互动方案…</p>
                <div className="tv-progress" aria-label="加载进度">
                  <div style={{ width: `${Math.round((phase.loaded / Math.max(phase.total, 1)) * 100)}%` }} />
                </div>
                <small>{phase.loaded} / {phase.total} 个素材</small>
              </>
            )}
            {phase.kind === 'error' && (
              <>
                <p>{phase.message}</p>
                <button type="button" className="tv-primary" onClick={onBack}>{backLabel}</button>
              </>
            )}
            {phase.kind === 'auth' && (
              <>
                <p>登录已过期，请重新登录后再查看。</p>
                <button type="button" className="tv-primary" onClick={handleAuth}>重新登录</button>
              </>
            )}
          </div>
        </div>
      )}

      {phase.kind === 'ready' && ui && engine && (
        <>
          {/* 3D 热点 */}
          <div className="tv-hotspots">
            {(config.hotspots ?? []).map((h, i) => (
              <button
                key={`${h.povId}-${i}`}
                type="button"
                className="tv-hotspot"
                ref={(el) => { hotspotRefs.current[i] = el }}
                onClick={(e) => { e.stopPropagation(); engine.selectPov(h.povId) }}
              >
                <span className="tv-hotspot__dot" />
                <span>{h.label}</span>
              </button>
            ))}
          </div>
          {ui.pointerLocked && <div className="tv-crosshair" />}

          {/* 顶栏 */}
          <div className="tv-topbar">
            <div className="tv-brand tv-glass">
              <button type="button" className="tv-back" onClick={onBack}>← {backLabel}</button>
              {tour.badge && <div className="tv-brand__badge">{tour.badge}</div>}
              <div className="tv-brand__text">
                <div className="tv-brand__title">
                  <span className="tv-brand__title-text">{tour.title}</span>
                  {adminPreview && tour.status !== 1 && <span className="tv-draft">草稿预览</span>}
                </div>
                <div className="tv-brand__sub">{tour.subtitle}</div>
              </div>
            </div>

            <div className="tv-times tv-glass" role="group" aria-label="光线">
              {LIGHTING.map((l) => (
                <button key={l.mode} type="button" className={`tv-time${ui.lighting === l.mode ? ' is-active' : ''}`} onClick={() => engine.setLighting(l.mode)}>
                  {l.label}
                </button>
              ))}
            </div>

            <div className="tv-actions">
              <button type="button" className={`tv-glass tv-icon-btn${!ui.isBird ? ' is-active' : ''}`} onClick={() => engine.enterWalk()}>
                🚶 {ui.isBird ? '自由走动 (Walk)' : '锁定鼠标视角'}
              </button>
              <button type="button" className={`tv-glass tv-icon-btn${ui.touring ? ' is-active' : ''}`} onClick={() => engine.toggleTour()}>
                {ui.touring ? '⏹ 停止导览' : '🎬 一键导览'}
              </button>
              {gallery.length > 0 && (
                <button type="button" className={`tv-glass tv-icon-btn${galleryOpen ? ' is-active' : ''}`} onClick={() => setGalleryOpen((v) => !v)}>
                  🖼️ 实景图
                </button>
              )}
            </div>
          </div>

          {/* 左侧面板 */}
          <aside className="tv-left tv-glass">
            <div>
              <div className="tv-section">空间导览</div>
              <div className="tv-rooms">
                {config.rooms.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    className={`tv-room${ui.room === r.key ? ' is-active' : ''}`}
                    disabled={!config.povs[r.key]?.length}
                    onClick={() => engine.selectRoom(r.key)}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {(config.povs[ui.room]?.length ?? 0) > 0 && (
              <div>
                <div className="tv-section">沉浸体验视角</div>
                <div className="tv-povs">
                  {config.povs[ui.room].map((p) => (
                    <button key={p.id} type="button" className={`tv-pov${ui.povId === p.id ? ' is-active' : ''}`} onClick={() => engine.selectPov(p.id)}>
                      <span>{p.name}</span>
                      {p.tag && <span className="tv-pov__tag">{p.tag}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(visibleToggles.length > 0 || (config.hotspots?.length ?? 0) > 0) && (
              <div>
                <div className="tv-section">互动机关</div>
                {visibleToggles.map((t) => (
                  <ToggleRow key={t.id} label={t.label} on={ui.toggles[t.id] ?? true} onChange={(v) => engine.setToggle(t.id, v)} />
                ))}
                {(config.hotspots?.length ?? 0) > 0 && (
                  <ToggleRow label="📍 3D 互动热点标签" on={ui.hotspotsOn} onChange={(v) => engine.setHotspotsVisible(v)} />
                )}
              </div>
            )}
          </aside>

          {/* Walk 控制板 */}
          {!ui.isBird && (
            <div className="tv-walkpad tv-glass">
              <button type="button" className="tv-walk-btn" title="前进 (↑ / W)" {...padHandlers(1, 0)}>▲</button>
              <button type="button" className="tv-walk-btn" title="后退 (↓ / S)" {...padHandlers(-1, 0)}>▼</button>
              <button type="button" className="tv-walk-btn" title="左移 (← / A)" {...padHandlers(0, -1)}>◀</button>
              <button type="button" className="tv-walk-btn" title="右移 (→ / D)" {...padHandlers(0, 1)}>▶</button>
              <span className="tv-walk-hint">
                <kbd>↑↓←→</kbd> / <kbd>WASD</kbd> 走动 · <kbd>Q/E</kbd> 高度 · <kbd>Shift</kbd> 加速 · 拖曳转头
              </span>
            </div>
          )}

          {/* 底部 HUD */}
          <div className="tv-hud tv-glass">
            <span className="tv-hud__pill">{currentPov?.name}</span>
            {currentPov?.desc && <span className="tv-hud__desc">{currentPov.desc}</span>}
          </div>

          {/* 右下：实景图 + 小地图 */}
          {(photo || config.minimap) && (
            <div className="tv-mini tv-glass">
              {photo && (
                <button
                  type="button"
                  className="tv-photo"
                  disabled={!photoUrl}
                  onClick={() => photoUrl && setLightbox(photoUrl)}
                  title="点击放大"
                >
                  {photoUrl ? <img src={photoUrl} alt={photo.label} /> : <div className="tv-photo__missing">图片暂不可用</div>}
                  <span className="tv-photo__caption">
                    <span>{photo.label}</span>
                    <span>🔍 放大</span>
                  </span>
                </button>
              )}
              {config.minimap && (
                <div>
                  <div className="tv-mini__head">
                    <span>平面导航图</span>
                    <span className="tv-accent">点击传送</span>
                  </div>
                  <canvas ref={minimapRef} className="tv-minimap" width={240} height={240} />
                </div>
              )}
            </div>
          )}

          {/* 右侧实景图库 */}
          {galleryOpen && (
            <aside className="tv-drawer tv-glass" aria-label="实景图">
              <div className="tv-drawer__title">
                <span>🖼️ 实景图对照（点击放大）</span>
                <button type="button" className="tv-close" onClick={() => setGalleryOpen(false)} aria-label="关闭">✕</button>
              </div>
              {gallery.map((section, si) => (
                <div key={`${section.title}-${si}`} className="tv-gallery-section">
                  <div className="tv-section tv-section--accent">{section.title}</div>
                  {section.items.map((item, ii) => {
                    const url = images[item.assetKey]
                    return (
                      <div key={`${item.assetKey}-${ii}`} className="tv-ref-card">
                        {item.caption && <div className="tv-ref-card__caption">{item.caption}</div>}
                        {url
                          ? <img src={url} alt={item.caption ?? item.assetKey} onClick={() => setLightbox(url)} />
                          : <div className="tv-photo__missing">图片暂不可用</div>}
                      </div>
                    )
                  })}
                </div>
              ))}
            </aside>
          )}

          {adminPreview && missingNodes.length > 0 && (
            <div className="tv-warning tv-glass" role="status">
              ⚠️ 模型中找不到以下节点：{missingNodes.slice(0, 8).join('、')}{missingNodes.length > 8 ? ' …' : ''}
            </div>
          )}
        </>
      )}

      {lightbox && (
        <div className="tv-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="图片放大">
          <img src={lightbox} alt="" />
        </div>
      )}
    </div>
  )
}

function ToggleRow({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="tv-toggle-row">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={`tv-switch${on ? ' is-on' : ''}`} onClick={() => onChange(!on)} />
    </div>
  )
}

export default TourViewer
