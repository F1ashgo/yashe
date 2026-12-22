import { EyeOff, Eye, Sun, Sunset, Moon, Footprints, Play, Square, Images, MapPin, MessageSquarePlus, Compass, Layers, ChevronUp, ChevronDown, Ruler } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { API_BASE_URL } from '../../config/api'
import type { LightingMode, SceneType, TourAnnotation, TourDetail, Vec3 } from '../../types/tour'
import { createTourAssetLoader, TourAuthExpiredError, type TourAssetLoader } from '../../utils/tourAssets'
import { collectImageAssetKeys } from '../../utils/validateTourConfig'
import { type PendingNote, AnnotationDraftModal, AnnotationDrawer } from './AnnotationOverlay'
import { prepareMemberTour } from '../../utils/memberTour'
import VirtualJoystick from './VirtualJoystick'
import { isWebGLAvailable, TourEngine, type EngineState, type MeasureItem, type ViewSnapshot } from './engine/TourEngine'
import { resolveRoomPhoto } from './photoResolver'
import './TourViewer.css'

export interface PlanSwitchOption {
  id: number
  label: string
  active: boolean
}

export interface TourViewerProps {
  tour: TourDetail
  token: string
  onBack: () => void
  backLabel: string
  /** 401 时调用（跳转登录）；未提供时使用 onBack */
  onAuthExpired?: () => void
  /** 后台预览：显示草稿标记及缺失节点提示 */
  adminPreview?: boolean
  initialView?: ViewSnapshot
  onCompare?: (view: ViewSnapshot) => void
  compareLabel?: string
  planOptions?: PlanSwitchOption[]
  onSelectPlan?: (id: number, view: ViewSnapshot) => void
  onCapture?: (view: ViewSnapshot) => void
  /** 打开查看器后自动定位到指定批注（供后台「在 3D 中定位」使用） */
  initialAnnotationId?: number | null
  /** 公开免登录分享模式下的 shareToken */
  shareToken?: string
  /** 公开分享模式下是否允许访客提交新批注（默认 true） */
  allowComments?: boolean
  onDraftChange?: (t: TourDetail) => void
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
  | { kind: 'auth' }

const plainLabel = (text: string) => text.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '')

const LIGHTING: { mode: LightingMode; label: string }[] = [
  { mode: 'day', label: '日间' },
  { mode: 'dusk', label: '黄昏' },
  { mode: 'night', label: '夜景' },
]

const MOBILE_MEDIA = '(max-width: 760px), (pointer: coarse)'

function useIsMobileViewer() {
  const [mobile, setMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(MOBILE_MEDIA).matches : false,
  )
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MEDIA)
    const update = () => setMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return mobile
}

function TourViewer(props: TourViewerProps) {
  const [selection, setSelection] = useState<{ tour: TourDetail; view: ViewSnapshot; focus?: number; pending?: PendingNote }>()
  const [error, setError] = useState('')
  const seq = useRef(0)
  const active = selection?.tour ?? props.tour
  const changeVersion = async (revision: number, view: ViewSnapshot, focus?: number, pending?: PendingNote) => {
    const request = ++seq.current
    const path = props.shareToken
      ? `share/tours/${encodeURIComponent(props.shareToken)}/plans/${active.id}`
      : `tours/${active.id}`
    try {
      setError('')
      const res = await fetch(`${API_BASE_URL}/${path}/versions/${revision}`, {
        headers: props.shareToken ? {} : { Authorization: 'Bearer ' + props.token },
      })
      if (res.status === 401 && props.onAuthExpired) return props.onAuthExpired()
      if (!res.ok) throw Error()
      const data = (await res.json()).data.tour as TourDetail
      if (data.id !== active.id || data.revision !== revision) throw Error()
      if (pending && data.versions?.[0] && data.versions[0].number > revision) {
        if (request === seq.current) await changeVersion(data.versions[0].number, view, undefined, pending)
        return
      }
      const { tour } = await prepareMemberTour(data)
      if (request === seq.current) setSelection({ tour, view, focus, pending })
    } catch {
      if (request === seq.current) setError('版本加载失败，请检查访问权限或重试')
    }
  }
  return <>
    <VersionScene {...props} pending={selection?.pending} key={active.id + '-' + active.revision} tour={active}
      initialView={selection?.view ?? props.initialView} initialAnnotationId={selection?.focus ?? props.initialAnnotationId}
      changeVersion={changeVersion} />
    {error && <button className="tv-warning tv-glass" onClick={() => setError('')}>{error} ×</button>}
  </>
}

function VersionScene({ pending, changeVersion, onDraftChange, tour, token, onBack, backLabel, onAuthExpired, adminPreview, initialView, onCompare, compareLabel, planOptions, onSelectPlan, onCapture, initialAnnotationId, shareToken, allowComments = true }: TourViewerProps & {
  pending?: PendingNote
  changeVersion: (n: number, view: ViewSnapshot, focus?: number, pending?: PendingNote) => void
}) {
  const revision = tour.revision || 1
  const latest = tour.versions?.[0]?.number ?? revision
  const displayed = adminPreview && tour.revision ? revision + 1 : revision
  const [moving, setMoving] = useState<number>()
  const [notice, setNotice] = useState('')
  allowComments = allowComments && revision === latest
  const canCreateAnnotation = !adminPreview && allowComments
  const isMobile = useIsMobileViewer()
  const [clean, setClean] = useState(false)
  const [panel, setPanel] = useState(() => !window.matchMedia(MOBILE_MEDIA).matches)
  const [lightPopOpen, setLightPopOpen] = useState(false)
  const config = tour.sceneConfig
  const canvasHost = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLCanvasElement>(null)
  const hotspotRefs = useRef<(HTMLButtonElement | null)[]>([])
  const annPinRefs = useRef<(HTMLButtonElement | null)[]>([])
  const engineRef = useRef<TourEngine | null>(null)
  const loaderRef = useRef<TourAssetLoader | null>(null)

  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [ui, setUi] = useState<EngineState | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [missingNodes, setMissingNodes] = useState<string[]>([])
  const [annotations, setAnnotations] = useState<TourAnnotation[]>([])
  const [retryNote, setRetryNote] = useState(pending)
  const [annMode, setAnnMode] = useState(!!pending)
  const [annDrawerOpen, setAnnDrawerOpen] = useState(false)
  const [selectedAnnId, setSelectedAnnId] = useState<number | null>(null)
  const [showResolvedPins, setShowResolvedPins] = useState(false)
  const [showAnnPins, setShowAnnPins] = useState(true)
  const [measureMode, setMeasureMode] = useState(false)
  const [measures, setMeasures] = useState<MeasureItem[]>([])
  const [measureHasStart, setMeasureHasStart] = useState(false)
  const measureLabelRefs = useRef<(HTMLDivElement | null)[]>([])
  const measurePreviewRef = useRef<HTMLDivElement | null>(null)
  const [annDraft, setAnnDraft] = useState<{ pos: Vec3; view: ViewSnapshot } | null>(null)
  const initialAnnHandled = useRef(false)
  const lightboxOpenRef = useRef(false)
  lightboxOpenRef.current = lightbox !== null
  const annEscRef = useRef({ mode: false, draft: false, measure: false, measureStart: false })
  annEscRef.current = { mode: annMode, draft: annDraft !== null, measure: measureMode, measureStart: measureHasStart }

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
    const loader = createTourAssetLoader(tour.id, token, shareToken, adminPreview ? undefined : tour.revision)
    loaderRef.current = loader
    const imageKeys = collectImageAssetKeys(config)
    setPhase({ kind: 'loading' })
    setImages({})
    const modelTask = needsGlb && tour.modelAssetKey
      ? loader.getArrayBuffer(tour.modelAssetKey) : Promise.resolve(null)

    modelTask
      .then(async (buffer) => {
        if (cancelled) return
        const engine = await TourEngine.create({
          container: host,
          config,
          sceneType,
          model: buffer,
          loadAssetBuffer: (key) => loader.getArrayBuffer(key),
          onState: (patch) => { if (!cancelled) setUi((prev) => (prev ? { ...prev, ...patch } : (patch as EngineState))) },
        })
        if (cancelled) {
          engine.dispose()
          return
        }
        if (initialView && engine.restoreView(initialView) === false) setNotice('原位置受阻，已改用可用视角')
        engineRef.current = engine
        setUi(engine.getState())
        setMissingNodes([...engine.missingNodes])
        setPhase({ kind: 'ready' })
        // Keep the scene interactive while protected reference images arrive.
        const queue = [...imageKeys]
        async function loadPhotos() {
          while (!cancelled && queue.length) {
            const key = queue.shift()!
            try {
              const url = await loader.getImageUrl(key)
              if (!cancelled) setImages(prev => ({ ...prev, [key]: url }))
            } catch (err) {
              if (err instanceof TourAuthExpiredError) {
                queue.length = 0
                if (!cancelled) {
                  engine.dispose()
                  engineRef.current = null
                  setPhase({ kind: 'auth' })
                }
              }
            }
          }
        }
        await Promise.all(Array.from({ length: 3 }, loadPhotos))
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
  }, [tour.id, tour.sceneType, tour.modelAssetKey, token, shareToken, config, initialView])

  // engine 就绪后绑定热点与小地图 DOM
  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setHotspotElements(hotspotRefs.current)
    engine.setMinimapCanvas(minimapRef.current)
    return () => engine.setMinimapCanvas(null)
  }, [phase.kind])

  // 加载当前方案的 3D 批注
  useEffect(() => {
    initialAnnHandled.current = false
    const controller = new AbortController()
    const url = shareToken
      ? `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken)}/plans/${tour.id}/annotations`
      : `${API_BASE_URL}/tours/${tour.id}/annotations`
    const headers: Record<string, string> = shareToken ? {} : { Authorization: `Bearer ${token}` }
    fetch(url, { headers, signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return
        const json = await res.json()
        if (!controller.signal.aborted && Array.isArray(json.data?.list)) {
          setAnnotations((json.data.list as TourAnnotation[]).filter(a => (a.originRevision ?? 1) <= displayed))
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [tour.id, token, shareToken, displayed])

  // 同步批注模式到引擎
  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setAnnotationMode(annMode && !annDraft, (hit) => {
      if (adminPreview && moving) {
        setAnnMode(false)
        void fetch(`${API_BASE_URL}/admin/tours/${tour.id}/pins/${moving}`, {
          method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ base: revision, pos: hit.pos }),
        }).then(async res => {
          if (!res.ok) throw Error()
          onDraftChange?.((await res.json()).data.tour)
          setAnnotations(prev => prev.map(a => a.id === moving
            ? { ...a, placements: { ...a.placements, [displayed]: hit.pos } } : a))
          setNotice('已更新草稿中的批注位置')
        }).catch(() => setNotice('定位失败，请刷新草稿'))
        return
      }
      setAnnDraft(hit)
    })
    return () => engine.setAnnotationMode(false)
  }, [phase.kind, annMode, annDraft, moving, adminPreview, displayed, revision, onDraftChange, token, tour.id])

  const located = useMemo(() => annotations.map(a => {
    if ((a.originRevision ?? 1) === displayed) return a
    const pos = a.placements?.[displayed]
    return pos ? { ...a, pos, cameraTarget: pos } : { ...a, unplaced: true }
  }), [annotations, displayed])

  const visiblePins = useMemo(
    () => located.filter(a => !a.unplaced && (showResolvedPins || a.status !== 'resolved' || a.id === selectedAnnId)),
    [located, showResolvedPins, selectedAnnId],
  )

  // 同步 3D 批注 Pin 到引擎投影
  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setAnnotationPins(visiblePins, annPinRefs.current, !clean && showAnnPins)
  }, [phase.kind, visiblePins, clean, showAnnPins])

  // 同步 3D 测距模式与标签元素到引擎
  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setMeasureMode(measureMode, (items, hasStart) => {
      setMeasures(items)
      setMeasureHasStart(hasStart)
    })
    return () => engine.setMeasureMode(false)
  }, [phase.kind, measureMode])

  useEffect(() => {
    const engine = engineRef.current
    if (phase.kind !== 'ready' || !engine) return
    engine.setMeasureLabelElements(measureLabelRefs.current, measurePreviewRef.current)
  }, [phase.kind, measures.length, measureMode])

  const focusAnnotation = useCallback((ann: TourAnnotation) => {
    setSelectedAnnId(ann.id)
    setGalleryOpen(false)
    setAnnDrawerOpen(true)
    if (ann.unplaced) return
    engineRef.current?.flyToAnnotation(ann.cameraPos, ann.cameraTarget, {
      isBird: ann.isBird,
      lighting: ann.lighting,
      room: ann.roomKey,
      povId: ann.povId,
    })
  }, [])

  // 后台「在 3D 中定位」自动飞到指定批注
  useEffect(() => {
    if (!initialAnnotationId || initialAnnHandled.current || phase.kind !== 'ready') return
    const target = located.find((a) => a.id === initialAnnotationId)
    if (!target) return
    initialAnnHandled.current = true
    focusAnnotation(target)
  }, [initialAnnotationId, phase.kind, located, focusAnnotation])

  // 锁定页面滚动 + Esc 关闭浮层
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (lightboxOpenRef.current) setLightbox(null)
      else if (annEscRef.current.measureStart) engineRef.current?.cancelActiveMeasure()
      else if (annEscRef.current.measure) setMeasureMode(false)
      else if (annEscRef.current.draft) setAnnDraft(null)
      else if (annEscRef.current.mode) setAnnMode(false)
      else { setGalleryOpen(false); setAnnDrawerOpen(false); setClean(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const engine = engineRef.current
  const photo = useMemo(() => (ui
    ? resolveRoomPhoto(config, ui.photoContext)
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

  const elevHandlers = (up: number) => ({
    onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); engine?.setPadUp(up) },
    onPointerUp: (e: React.PointerEvent) => { e.stopPropagation(); engine?.setPadUp(0) },
    onPointerCancel: () => engine?.setPadUp(0),
    onPointerLeave: () => engine?.setPadUp(0),
  })

  const closeMobileSheets = useCallback(() => {
    setPanel(false)
    setGalleryOpen(false)
    setAnnDrawerOpen(false)
    setLightPopOpen(false)
  }, [])

  const anySheetOpen = panel || galleryOpen || annDrawerOpen || lightPopOpen

  return (
    <div className={`tv-root${clean ? ' tv-clean' : ''}${isMobile ? ' tv-mobile' : ''}`} role="application" aria-label={`${tour.title} 3D 互动方案`}>
      <div ref={canvasHost} className="tv-canvas-host" />

      {phase.kind !== 'ready' && (
        <div className="tv-overlay">
          <div className="tv-overlay__card tv-glass">
            {phase.kind === 'loading' && (
              <>
                <div className="tv-spinner" aria-hidden="true" />
                <p>正在加载 3D 互动方案…</p>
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
          {clean && <button type="button" className="tv-restore tv-glass tv-icon-btn" aria-label="显示界面" onClick={() => setClean(false)}><Eye size={17} /></button>}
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
                <span>{plainLabel(h.label)}</span>
              </button>
            ))}
          </div>

          {/* 3D 空间批注 Pin */}
          <div className="tv-hotspots">
            {visiblePins.map((ann, i) => {
              const num = annotations.findIndex((x) => x.id === ann.id) + 1
              return (
                <button
                  key={ann.id}
                  ref={(el) => { annPinRefs.current[i] = el }}
                  type="button"
                  className={`tv-ann-pin is-${ann.status}${selectedAnnId === ann.id ? ' is-selected' : ''}`}
                  title={ann.content}
                  onClick={(e) => { e.stopPropagation(); focusAnnotation(ann) }}
                >
                  {num}
                </button>
              )
            })}
          </div>

          {/* 测距模式提示条 */}
          {measureMode && (
            <div className="tv-ann-banner tv-glass">
              <Ruler size={14} />
              <span>
                {measureHasStart
                  ? '已选起点，请点击第 2 个点完成量测（按住 Shift 锁定水平／垂直）'
                  : '测距模式：点击 3D 场景任意两点量测距离（按住 Shift 锁定水平／垂直）'}
              </span>
              {measureHasStart && (
                <button type="button" onClick={() => engine.cancelActiveMeasure()}>重选起点</button>
              )}
              {measures.length > 0 && (
                <button type="button" onClick={() => engine.clearMeasures()}>清除全部 ({measures.length})</button>
              )}
              <button type="button" onClick={() => setMeasureMode(false)}>退出</button>
            </div>
          )}

          {/* 3D 测距长度标签 */}
          <div className="tv-hotspots" aria-hidden={clean}>
            {measures.map((m, idx) => (
              <div
                key={m.id}
                ref={(el) => { measureLabelRefs.current[idx] = el }}
                className="tv-measure-label"
              >
                <span>{m.mm} mm</span>
                <button
                  type="button"
                  className="tv-measure-del"
                  aria-label="删除此测距"
                  onClick={(e) => { e.stopPropagation(); engine.removeMeasure(m.id) }}
                >
                  ×
                </button>
              </div>
            ))}
            <div ref={measurePreviewRef} className="tv-measure-label is-preview" />
          </div>

          {annMode && !annDraft && (
            <div className="tv-ann-banner tv-glass">
              <MapPin size={14} /> {adminPreview ? '点击新位置以移动草稿批注' : '点击 3D 模型任意位置添加批注'}（按 Esc 退出）
              <button type="button" onClick={() => setAnnMode(false)}>退出</button>
            </div>
          )}
          {ui.pointerLocked && <div className="tv-crosshair" />}

          {notice && <button className="tv-warning tv-glass" onClick={() => setNotice('')}>{notice} ×</button>}
          {/* 顶栏 */}
          <div className="tv-topbar">
            <div className="tv-brand tv-glass">
              <button type="button" className="tv-back" onClick={onBack}>← {isMobile ? '返回' : backLabel}</button>
              {!adminPreview && !!tour.versions?.length && (
                <label className="tv-version">
                  V{revision} {revision === latest ? '最新' : '只读'} ▾
                  <select aria-label="版本历史" value={revision}
                  title={tour.versions.find(v => v.number === revision)?.summary}
                  onChange={e => changeVersion(Number(e.target.value), engine.captureView())}>
                  {tour.versions.map(v => <option key={v.number} value={v.number}>
                    V{v.number} {v.number === latest ? '最新' : '只读'} · {v.publishedAt.slice(0,10)} · {v.summary}
                  </option>)}
                </select>
                </label>
              )}
              {tour.badge && <div className="tv-brand__badge">{tour.badge}</div>}
              <div className="tv-brand__text">
                <div className="tv-brand__title">
                  <span className="tv-brand__title-text">{tour.title}</span>
                  {adminPreview && <span className="tv-draft">草稿预览</span>}
                </div>
                <div className="tv-brand__sub">{tour.subtitle}</div>
              </div>
            </div>

            {!isMobile && (
              <div className="tv-times tv-glass" role="group" aria-label="光线">
                {LIGHTING.map((l) => (
                  <button key={l.mode} type="button" className={`tv-time${ui.lighting === l.mode ? ' is-active' : ''}`} onClick={() => engine.setLighting(l.mode)}>
                    {l.mode === 'day' ? <Sun size={14} /> : l.mode === 'dusk' ? <Sunset size={14} /> : <Moon size={14} />} {l.label}
                  </button>
                ))}
              </div>
            )}

            <div className="tv-actions">
              {!isMobile && (
                <button type="button" className="tv-glass tv-icon-btn" aria-expanded={panel} onClick={() => { setGalleryOpen(false); setPanel(!panel) }}>空间</button>
              )}
              {planOptions && planOptions.length > 2 && onSelectPlan ? (
                <div className="tv-plans tv-glass" role="group" aria-label="方案对比">
                  {planOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className={`tv-plan-btn${opt.active ? ' is-active' : ''}`}
                      onClick={() => onSelectPlan(opt.id, engine.captureView())}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : (
                onCompare && <button type="button" className="tv-glass tv-icon-btn" onClick={() => onCompare(engine.captureView())}>{compareLabel}</button>
              )}
              <button type="button" className="tv-glass tv-icon-btn" title="隐藏界面" aria-label="隐藏界面" onClick={() => { closeMobileSheets(); setAnnMode(false); setClean(true) }}><EyeOff size={16} /></button>
              {!isMobile && canCreateAnnotation && (
                <button
                  type="button"
                  className={`tv-glass tv-icon-btn${annMode ? ' is-active' : ''}`}
                  onClick={() => { setAnnMode((v) => !v); setMeasureMode(false); setGalleryOpen(false) }}
                >
                  <MessageSquarePlus size={15} /> {annMode ? '退出批注' : '批注模式'}
                </button>
              )}
              {!isMobile && (
                <button
                  type="button"
                  className={`tv-glass tv-icon-btn${measureMode ? ' is-active' : ''}`}
                  onClick={() => { setMeasureMode((v) => !v); setAnnMode(false); setGalleryOpen(false) }}
                >
                  <Ruler size={15} /> {measureMode ? '退出测距' : '测距'}
                </button>
              )}
              {!isMobile && (
                <button
                  type="button"
                  className={`tv-glass tv-icon-btn${annDrawerOpen ? ' is-active' : ''}`}
                  onClick={() => { setGalleryOpen(false); setAnnDrawerOpen((v) => !v) }}
                >
                  <MapPin size={15} /> 批注{annotations.length > 0 ? ` (${annotations.length})` : ''}
                </button>
              )}
              {!isMobile && (
                <button type="button" className={`tv-glass tv-icon-btn${!ui.isBird ? ' is-active' : ''}`} onClick={() => engine.enterWalk()}>
                  <Footprints size={15} /> {ui.isBird ? '漫游' : '锁定视角'}
                </button>
              )}
              {!isMobile && (
                <button type="button" className={`tv-glass tv-icon-btn${ui.touring ? ' is-active' : ''}`} onClick={() => engine.toggleTour()}>
                  {ui.touring ? <Square size={14} /> : <Play size={14} />} {ui.touring ? '停止' : '导览'}
                </button>
              )}
              {!isMobile && gallery.length > 0 && (
                <button type="button" className={`tv-glass tv-icon-btn${galleryOpen ? ' is-active' : ''}`} onClick={() => { setAnnDrawerOpen(false); setGalleryOpen((v) => !v) }}>
                  <Images size={15} /> 参考图
                </button>
              )}
            </div>
          </div>

          {/* 左侧面板（移动端作为底部抽屉显示） */}
          <aside hidden={!panel} className="tv-left tv-glass">
            {isMobile && (
              <div className="tv-drawer__title">
                <span><Layers size={14} /> 空间与视角</span>
                <button type="button" className="tv-close" onClick={() => setPanel(false)} aria-label="关闭">✕</button>
              </div>
            )}
            {onCapture && <button type="button" className="tv-primary" onClick={() => onCapture(engine.captureView())}>用当前镜头更新所选视角</button>}
            <div>
              <div className="tv-section">空间导览</div>
              <div className="tv-rooms">
                {config.rooms.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    className={`tv-room${ui.room === r.key ? ' is-active' : ''}`}
                    disabled={!config.povs[r.key]?.length}
                    onClick={() => { engine.selectRoom(r.key); if (isMobile) setPanel(false) }}
                  >
                    {plainLabel(r.label)}
                  </button>
                ))}
              </div>
            </div>

            {(config.povs[ui.room]?.length ?? 0) > 0 && (
              <div>
                <div className="tv-section">沉浸体验视角</div>
                <div className="tv-povs">
                  {config.povs[ui.room].map((p) => (
                    <button key={p.id} type="button" className={`tv-pov${ui.povId === p.id ? ' is-active' : ''}`} onClick={() => { engine.selectPov(p.id); if (isMobile) setPanel(false) }}>
                      <span>{plainLabel(p.name)}</span>
                      {p.tag && <span className="tv-pov__tag">{p.tag}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(visibleToggles.length > 0 || (config.hotspots?.length ?? 0) > 0 || annotations.length > 0) && (
              <div>
                <div className="tv-section">场景设置</div>
                {visibleToggles.map((t) => (
                  <ToggleRow key={t.id} label={plainLabel(t.label)} on={ui.toggles[t.id] ?? true} onChange={(v) => engine.setToggle(t.id, v)} />
                ))}
                {(config.hotspots?.length ?? 0) > 0 && (
                  <ToggleRow label="显示热点" on={ui.hotspotsOn} onChange={(v) => engine.setHotspotsVisible(v)} />
                )}
                {annotations.length > 0 && (
                  <ToggleRow label="显示批注点" on={showAnnPins} onChange={setShowAnnPins} />
                )}
              </div>
            )}
          </aside>

          {/* Walk 控制板（桌面端键盘/按钮；移动端左下角 360° 虚拟摇杆） */}
          {!ui.isBird && !isMobile && (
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

          {isMobile && !ui.isBird && !annMode && !anySheetOpen && (
            <div className="tv-joystick-zone">
              <div className="tv-joystick-row">
                <VirtualJoystick onMove={(fwd, right) => engine.setPadMove(fwd, right)} />
                <div className="tv-elev-pad tv-glass" role="group" aria-label="视角高度">
                  <button type="button" className="tv-elev-btn" aria-label="升高视角" {...elevHandlers(1)}>
                    <ChevronUp size={18} />
                  </button>
                  <span className="tv-elev-label">高度</span>
                  <button type="button" className="tv-elev-btn" aria-label="降低视角" {...elevHandlers(-1)}>
                    <ChevronDown size={18} />
                  </button>
                </div>
              </div>
              <span className="tv-joystick-hint">摇杆移动 · 滑屏环视</span>
            </div>
          )}

          {/* 移动端光线 & 导览浮层 */}
          {isMobile && lightPopOpen && (
            <div className="tv-mobile-light-pop tv-glass">
              <div className="tv-times" role="group" aria-label="光线">
                {LIGHTING.map((l) => (
                  <button key={l.mode} type="button" className={`tv-time${ui.lighting === l.mode ? ' is-active' : ''}`} onClick={() => engine.setLighting(l.mode)}>
                    {l.mode === 'day' ? <Sun size={14} /> : l.mode === 'dusk' ? <Sunset size={14} /> : <Moon size={14} />} {l.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`tv-time${ui.touring ? ' is-active' : ''}`}
                onClick={() => { engine.toggleTour(); setLightPopOpen(false) }}
              >
                {ui.touring ? <Square size={14} /> : <Play size={14} />} {ui.touring ? '停止导览' : '自动导览'}
              </button>
            </div>
          )}

          {/* 移动端底部导航栏 */}
          {isMobile && (
            <nav className="tv-mobile-dock tv-glass" aria-label="3D 导航控制">
              <button
                type="button"
                className={`tv-dock-btn${panel ? ' is-active' : ''}`}
                onClick={() => { const next = !panel; closeMobileSheets(); setPanel(next) }}
              >
                <Layers size={17} />
                <span>空间</span>
              </button>
              <button
                type="button"
                className={`tv-dock-btn${lightPopOpen ? ' is-active' : ''}`}
                onClick={() => { const next = !lightPopOpen; closeMobileSheets(); setLightPopOpen(next) }}
              >
                {ui.lighting === 'day' ? <Sun size={17} /> : ui.lighting === 'dusk' ? <Sunset size={17} /> : <Moon size={17} />}
                <span>光线</span>
              </button>
              {canCreateAnnotation && (
                <button
                  type="button"
                  className={`tv-dock-btn${annMode ? ' is-active' : ''}`}
                  onClick={() => { closeMobileSheets(); setMeasureMode(false); setAnnMode((v) => !v) }}
                >
                  <MessageSquarePlus size={17} />
                  <span>{annMode ? '退出' : '批注点'}</span>
                </button>
              )}
              <button
                type="button"
                className={`tv-dock-btn${measureMode ? ' is-active' : ''}`}
                onClick={() => { closeMobileSheets(); setAnnMode(false); setMeasureMode((v) => !v) }}
              >
                <Ruler size={17} />
                <span>{measureMode ? '退出' : '测距'}</span>
              </button>
              <button
                type="button"
                className={`tv-dock-btn${annDrawerOpen ? ' is-active' : ''}`}
                onClick={() => { const next = !annDrawerOpen; closeMobileSheets(); setAnnMode(false); setAnnDrawerOpen(next) }}
              >
                <MapPin size={17} />
                <span>批注{annotations.length > 0 ? `(${annotations.length})` : ''}</span>
              </button>
              {gallery.length > 0 && (
                <button
                  type="button"
                  className={`tv-dock-btn${galleryOpen ? ' is-active' : ''}`}
                  onClick={() => { const next = !galleryOpen; closeMobileSheets(); setGalleryOpen(next) }}
                >
                  <Images size={17} />
                  <span>参考图</span>
                </button>
              )}
              <button
                type="button"
                className={`tv-dock-btn${!ui.isBird ? ' is-active' : ''}`}
                onClick={() => { closeMobileSheets(); if (ui.isBird) engine.enterWalk(); else engine.enterBird() }}
              >
                {ui.isBird ? <Footprints size={17} /> : <Compass size={17} />}
                <span>{ui.isBird ? '漫游' : '鸟瞰'}</span>
              </button>
            </nav>
          )}

          {/* 右下：参考图 + 小地图 */}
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

          {/* 批注抽屉 */}
          {annDrawerOpen && (
            <AnnotationDrawer
              tourId={tour.id}
              token={token}
              shareToken={shareToken}
              guestMode={Boolean(shareToken)}
              allowComments={allowComments}
              revision={revision} latest={latest}
              onVersion={(rev, ann) => changeVersion(rev,engine.captureView(),ann.id)}
              onReposition={adminPreview && tour.revision ? ann => {
                setMoving(ann.id); setAnnDrawerOpen(false); setAnnMode(true)
              } : undefined}
              annotations={located}
              selectedId={selectedAnnId}
              showResolved={showResolvedPins}
              adminPreview={adminPreview}
              onToggleShowResolved={setShowResolvedPins}
              onSelect={focusAnnotation}
              onUpdated={(updated) => setAnnotations((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))}
              onDeleted={(id) => {
                setAnnotations((prev) => prev.filter((a) => a.id !== id))
                if (selectedAnnId === id) setSelectedAnnId(null)
              }}
              onZoomPhoto={(url) => setLightbox(url)}
              onClose={() => setAnnDrawerOpen(false)}
            />
          )}

          {/* 新建批注弹窗 */}
          {annDraft && (
            <AnnotationDraftModal revision={revision}
              tourId={tour.id}
              token={token}
              shareToken={shareToken}
              draft={annDraft}
              pending={retryNote}
              onRetry={note => changeVersion(revision, engine.captureView(), undefined, note)}
              onCancel={() => { setRetryNote(undefined); setAnnDraft(null) }}
              onCreated={(created) => {
                setRetryNote(undefined)
                setAnnotations((prev) => [...prev, created])
                setAnnDraft(null)
                setAnnMode(false)
                setSelectedAnnId(created.id)
                setAnnDrawerOpen(true)
              }}
            />
          )}

          {/* 右侧参考图库 */}
          {galleryOpen && (
            <aside className="tv-drawer tv-glass" aria-label="参考图">
              <div className="tv-drawer__title">
                <span><Images size={15} /> 参考图对照（点击放大）</span>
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
