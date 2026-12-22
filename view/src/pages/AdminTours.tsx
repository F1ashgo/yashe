import RevisionPanel from '../components/tour/RevisionPanel'
import FinishEditor from '../components/tour/FinishEditor'
import ZipImportModal from '../components/tour/ZipImportModal'
import AdminTourAnnotations from '../components/tour/AdminTourAnnotations'
import ShareLinkModal from '../components/tour/ShareLinkModal'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { ArrowLeft, Box, Copy, Eye, FileJson, FolderArchive, ImageIcon, MapPin, Plus, RefreshCw, Search, Share2, Trash2, Upload } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'
import { TOUR_CONFIG_SKELETON, type SceneType, type TourAssetMeta, type TourDetail, type TourSceneConfig, type TourSummary } from '../types/tour'
import { fetchProtectedImageUrl } from '../utils/tourAssets'
import { buildUnit13PlanATemplate, buildUnit13PlanBTemplate } from '../utils/unit13Template'
import { hasProceduralGeometry, validateTourConfig } from '../utils/validateTourConfig'
import './Dashboard.css'
import './AdminTours.css'

const TourViewer = lazy(() => import('../components/tour/TourViewer'))
const PlanComparison = lazy(() => import('../components/tour/PlanComparison'))

const PAGE_SIZE = 20
const MAX_IMAGE_MB = 15
const MAX_MODEL_MB = 50

interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  message: string
  data: T
}

function useAdminApi() {
  const navigate = useNavigate()
  const token = localStorage.getItem('admin_token') || ''

  const request = useCallback(async <T,>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> => {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
    if (init.body && !(init.body instanceof FormData)) headers['Content-Type'] = 'application/json'
    const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } })
    if (res.status === 401 || res.status === 403) {
      localStorage.removeItem('admin_token')
      navigate('/admin/login', { replace: true })
      throw new Error('登录已过期')
    }
    let body: { message?: string; data?: T } = {}
    try { body = await res.json() } catch { /* 非 JSON 响应 */ }
    return { ok: res.ok, status: res.status, message: body.message || (res.ok ? 'OK' : '请求失败'), data: (body.data ?? {}) as T }
  }, [token, navigate])

  return { token, request }
}

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatTime(value?: string | null) {
  return value ? value.replace('T', ' ').slice(0, 16) : '—'
}

// =====================================================================
// 页面入口：列表 / 编辑器
// =====================================================================

function AdminTours() {
  const [params] = useSearchParams()
  const editing = params.get('edit')
  const creating = params.get('create') === '1'
  return editing || creating ? <TourEditor /> : <TourList />
}

// =====================================================================
// 列表
// =====================================================================

function TourList() {
  const { token, request } = useAdminApi()
  const [params, setParams] = useSearchParams()
  const userId = params.get('userId')
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [list, setList] = useState<TourSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [preview, setPreview] = useState<{ tour: TourDetail; annotationId?: number | null } | null>(null)
  const [zipOpen, setZipOpen] = useState(false)
  const [shareTour, setShareTour] = useState<TourSummary | null>(null)
  const [tab, setTab] = useState<'tours' | 'annotations'>('tours')
  const [annTourFilter, setAnnTourFilter] = useState<number | null>(null)
  const [openAnnCount, setOpenAnnCount] = useState<number>(0)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({ keyword: keyword.trim(), page: String(page), size: String(PAGE_SIZE) })
      if (userId) q.set('userId', userId)
      if (status) q.set('status', status)
      const r = await request<{ data: { list: TourSummary[]; total: number } }>(`/admin/tours?${q}`)
      if (!r.ok) throw new Error(r.message)
      setList(r.data.data.list || [])
      setTotal(r.data.data.total || 0)
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : '加载失败' })
    } finally {
      setLoading(false)
    }
  }, [keyword, page, status, userId, request])

  useEffect(() => {
    const t = window.setTimeout(load, 250)
    return () => window.clearTimeout(t)
  }, [load])

  useEffect(() => {
    request<{ data: { openCount: number } }>('/admin/tour-annotations?page=1&size=1')
      .then((r) => { if (r.ok) setOpenAnnCount(r.data.data.openCount ?? 0) })
      .catch(() => {})
  }, [request])

  const openPreview = async (id: number, annotationId?: number | null) => {
    const r = await request<{ tour: TourDetail }>(`/admin/tours/${id}`)
    if (r.ok) setPreview({ tour: r.data.tour, annotationId: annotationId ?? null })
    else setMessage({ type: 'err', text: r.message })
  }

  const setTourStatus = async (tour: TourSummary, next: 0 | 1) => {
    const r = await request(`/admin/tours/${tour.id}/status?status=${next}`, { method: 'PATCH' })
    setMessage({ type: r.ok ? 'ok' : 'err', text: r.ok ? `「${tour.title}」${next ? '已发布' : '已下架'}` : r.message })
    if (r.ok) load()
  }

  const remove = async (tour: TourSummary) => {
    if (!window.confirm(`确定删除「${tour.title}」？该方案的所有素材文件将被永久删除。`)) return
    const r = await request(`/admin/tours/${tour.id}`, { method: 'DELETE' })
    setMessage({ type: r.ok ? 'ok' : 'err', text: r.ok ? '已删除' : r.message })
    if (r.ok) load()
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const createHref = () => {
    const next = new URLSearchParams(params)
    next.set('create', '1')
    setParams(next)
  }

  return (
    <div className="dash-body">
      <div className="dash-body__inner">
        <section className="dash-panel">
          <div className="dash-panel__head">
            <div>
              <span className="dash-panel__eyebrow">3D Interactive Tours</span>
              <h2><Box size={18} /> 3D 方案管理</h2>
            </div>
            <p>为会员创建专属 3D 互动方案，或审阅回复客户在 3D 空间中提交的批注意见。</p>
          </div>

          <div className="dash-tour-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tours'}
              className={`dash-tour-tab${tab === 'tours' ? ' is-active' : ''}`}
              onClick={() => setTab('tours')}
            >
              <Box size={14} /> 方案列表
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'annotations'}
              className={`dash-tour-tab${tab === 'annotations' ? ' is-active' : ''}`}
              onClick={() => setTab('annotations')}
            >
              <MapPin size={14} /> 方案批注
              {openAnnCount > 0 && <span className="dash-tour-tab__badge">{openAnnCount}</span>}
            </button>
          </div>

          {tab === 'annotations' ? (
            <AdminTourAnnotations
              token={token}
              request={request}
              initialTourId={annTourFilter}
              onClearTourFilter={() => setAnnTourFilter(null)}
              onLocateIn3D={(tourId, annId) => openPreview(tourId, annId)}
              onCountChanged={setOpenAnnCount}
            />
          ) : (
            <>
          <div className="dash-tour-toolbar">
            <div className="dash-search dash-promo-filters__search">
              <Search size={18} />
              <input value={keyword} onChange={(e) => { setKeyword(e.target.value); setPage(1) }} placeholder="搜索方案标题 / 会员姓名 / 邮箱…" />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="状态筛选">
              <option value="">全部状态</option>
              <option value="1">已发布</option>
              <option value="0">草稿</option>
            </select>
            <button type="button" className="dash-tour-btn" onClick={load} title="刷新"><RefreshCw size={15} /></button>
            <button type="button" className="dash-tour-btn" onClick={() => setZipOpen(true)}><FolderArchive size={15} /> 导入 ZIP</button>
            <button type="button" className="dash-tour-btn dash-tour-btn--primary" onClick={createHref}><Plus size={15} /> 新建方案</button>
          </div>

          {userId && (
            <div className="dash-tour-chip">
              仅显示会员 #{userId} 的方案
              <button type="button" onClick={() => { const n = new URLSearchParams(params); n.delete('userId'); setParams(n) }}>清除</button>
            </div>
          )}
          {message && <div className={`dash-tour-msg dash-tour-msg--${message.type}`} role="status">{message.text}</div>}

          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead><tr><th>方案</th><th>所属会员</th><th>状态</th><th>更新时间</th><th>操作</th></tr></thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="dash-table__empty">加载中…</td></tr>
                ) : list.length === 0 ? (
                  <tr><td colSpan={5} className="dash-table__empty">暂无 3D 方案</td></tr>
                ) : list.map((t) => (
                  <tr key={t.id} className="dash-table__row">
                    <td>
                      <div className="dash-tour-title">
                        {t.badge && <span className="dash-tour-badge">{t.badge}</span>}
                        {t.title}
                        {(t.openAnnotationCount ?? 0) > 0 && (
                          <button
                            type="button"
                            className="dash-tour-ann-chip"
                            onClick={() => { setAnnTourFilter(t.id); setTab('annotations') }}
                            title="查看该方案的待处理批注"
                          >
                            <MapPin size={11} /> {t.openAnnotationCount} 待处理
                          </button>
                        )}
                      </div>
                      {t.subtitle && <div className="dash-tour-sub">{t.subtitle}</div>}
                    </td>
                    <td>
                      <div>{t.userName || `#${t.userId}`}</div>
                      <div className="dash-tour-sub">{t.userEmail}</div>
                    </td>
                    <td><StatusBadge status={t.status} /></td>
                    <td>{formatTime(t.updatedAt)}</td>
                    <td>
                      <div className="dash-tour-actions">
                        <button type="button" onClick={() => openPreview(t.id)}><Eye size={14} /> 预览</button>
                        <button type="button" onClick={() => setShareTour(t)}><Share2 size={14} /> 分享</button>
                        <button type="button" onClick={() => setParams({ edit: String(t.id) })}>编辑</button>
                        {t.status === 1
                          ? <button type="button" onClick={() => setTourStatus(t, 0)}>下架</button>
                          : <button type="button" onClick={() => setTourStatus(t, 1)}>发布</button>}
                        <button type="button" className="is-danger" onClick={() => remove(t)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="dash-pagination">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
              <span>{page} / {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
            </div>
          )}
            </>
          )}
        </section>
      </div>

      {zipOpen && (
        <ZipImportModal
          request={request}
          initialUserId={userId ? Number(userId) : null}
          onClose={() => setZipOpen(false)}
          onImported={load}
          onPreview={(t) => setPreview({ tour: t })}
          onEdit={(id) => { setZipOpen(false); setParams({ edit: String(id) }) }}
        />
      )}

      {shareTour && (
        <ShareLinkModal
          tour={shareTour}
          request={request}
          onClose={() => setShareTour(null)}
        />
      )}

      {preview && (
        <Suspense fallback={<div className="dash-tour-preview-loading">3D 查看器加载中…</div>}>
          <PlanComparison
            tour={preview.tour}
            initialAnnotationId={preview.annotationId}
            token={token}
            adminPreview
            backLabel="关闭预览"
            onBack={() => { setPreview(null); load() }}
          />
        </Suspense>
      )}
    </div>
  )
}

function StatusBadge({ status }: { status: number }) {
  return status === 1
    ? <span className="dash-promo-badge dash-promo-badge--used">已发布</span>
    : <span className="dash-promo-badge dash-tour-badge--draft">草稿</span>
}

// =====================================================================
// 编辑器
// =====================================================================

interface EditorForm {
  userId: number | null
  userLabel: string
  title: string
  subtitle: string
  badge: string
  sceneType: SceneType
  coverAssetKey: string
  modelAssetKey: string
}

const skeletonText = () => JSON.stringify(TOUR_CONFIG_SKELETON, null, 2)

function TourEditor() {
  const { token, request } = useAdminApi()
  const [params, setParams] = useSearchParams()
  const editId = params.get('edit') ? Number(params.get('edit')) : null
  const [tour, setTour] = useState<TourDetail | null>(null)
  const [form, setForm] = useState<EditorForm>(() => ({
    userId: params.get('userId') ? Number(params.get('userId')) : null,
    userLabel: params.get('userLabel') || (params.get('userId') ? `会员 #${params.get('userId')}` : ''),
    title: '',
    subtitle: '',
    badge: '',
    sceneType: 'glb',
    coverAssetKey: '',
    modelAssetKey: '',
  }))
  const [configText, setConfigText] = useState(skeletonText)
  const [savedSnapshot, setSavedSnapshot] = useState('')
  const [loading, setLoading] = useState(editId !== null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [updatedDraft, setUpdatedDraft] = useState<TourDetail>()
  const [preview, setPreview] = useState<TourDetail | null>(null)

  const applyTour = useCallback((t: TourDetail) => {
    setTour(t)
    const next: EditorForm = {
      userId: t.userId,
      userLabel: t.userName ? `${t.userName}（${t.userEmail ?? ''}）` : `会员 #${t.userId}`,
      title: t.title,
      subtitle: t.subtitle ?? '',
      badge: t.badge ?? '',
      sceneType: (t.sceneType as SceneType) || 'glb',
      coverAssetKey: t.coverAssetKey ?? '',
      modelAssetKey: t.modelAssetKey ?? '',
    }
    const text = JSON.stringify(t.sceneConfig, null, 2)
    setForm(next)
    setConfigText(text)
    setSavedSnapshot(JSON.stringify([next, text]))
  }, [])

  useEffect(() => {
    if (editId === null) return
    let alive = true
    setLoading(true)
    request<{ tour: TourDetail }>(`/admin/tours/${editId}`)
      .then((r) => {
        if (!alive) return
        if (r.ok) applyTour(r.data.tour)
        else setMessage({ type: 'err', text: r.message })
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [editId, request, applyTour])

  const dirty = JSON.stringify([form, configText]) !== savedSnapshot

  // ---------- 校验 ----------
  const parsed = useMemo(() => {
    try { return { value: JSON.parse(configText) as unknown, error: null } } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : 'JSON 格式错误' }
    }
  }, [configText])
  const structureErrors = useMemo(
    () => (parsed.error ? [`JSON 格式错误：${parsed.error}`] : validateTourConfig(parsed.value)),
    [parsed],
  )
  const assets = tour?.assets ?? []
  const publishErrors = useMemo(() => {
    const errs = [...structureErrors]
    const imageKeys = new Set(assets.filter((a) => a.assetType === 'image').map((a) => a.assetKey))
    const modelKeys = new Set(assets.filter((a) => a.assetType === 'model').map((a) => a.assetKey))
    if (!parsed.error) {
      validateTourConfig(parsed.value, { imageAssetKeys: imageKeys })
        .filter((e) => e.startsWith('配置引用的图片不存在'))
        .forEach((e) => errs.push(e))
    }
    const needsGlb = form.sceneType === 'glb' || form.sceneType === 'hybrid'
    const needsProc = form.sceneType === 'procedural' || form.sceneType === 'hybrid'
    if (needsGlb) {
      if (!form.modelAssetKey) errs.push('请设置 3D 模型（.glb）')
      else if (!modelKeys.has(form.modelAssetKey)) errs.push(`模型素材不存在：${form.modelAssetKey}`)
    }
    if (needsProc && !parsed.error && !hasProceduralGeometry(parsed.value)) {
      errs.push('程序化场景缺少 geometry.shared 几何定义')
    }
    if (!form.coverAssetKey) errs.push('请设置封面图片')
    else if (!imageKeys.has(form.coverAssetKey)) errs.push(`封面素材不存在：${form.coverAssetKey}`)
    return errs
  }, [structureErrors, assets, parsed, form.sceneType, form.modelAssetKey, form.coverAssetKey])

  // ---------- 保存 ----------
  const save = async (): Promise<TourDetail | null> => {
    if (!form.userId) { setMessage({ type: 'err', text: '请选择所属会员' }); return null }
    if (!form.title.trim()) { setMessage({ type: 'err', text: '请填写方案标题' }); return null }
    if (structureErrors.length) { setMessage({ type: 'err', text: '场景配置有误，请先修正下方列出的问题' }); return null }
    setBusy(true)
    setMessage(null)
    try {
      const payload = {
        userId: form.userId,
        title: form.title.trim(),
        subtitle: form.subtitle,
        badge: form.badge,
        coverAssetKey: form.coverAssetKey,
        modelAssetKey: form.modelAssetKey,
        sceneType: form.sceneType,
        sceneConfig: configText,
        draftKey: tour?.draftKey,
      }
      const r = await request<{ tour: TourDetail }>(tour ? `/admin/tours/${tour.id}` : '/admin/tours', {
        method: tour ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      })
      if (!r.ok) throw new Error(r.message)
      applyTour(r.data.tour)
      setMessage({ type: 'ok', text: tour ? '已保存' : '草稿已创建，现在可以上传素材' })
      if (!tour) setParams({ edit: String(r.data.tour.id) }, { replace: true })
      return r.data.tour
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : '保存失败' })
      return null
    } finally {
      setBusy(false)
    }
  }

  const onSubmit = (e: FormEvent) => { e.preventDefault(); save() }

  const openPreview = async () => {
    const latest = dirty || !tour ? await save() : tour
    if (latest) setPreview(latest)
  }

  const setStatus = async (next: 0 | 1) => {
    if (!tour) return
    if (dirty) {
      const saved = await save()
      if (!saved) return
    }
    setBusy(true)
    const r = await request(`/admin/tours/${tour.id}/status?status=${next}`, { method: 'PATCH' }).catch(() => null)
    setBusy(false)
    if (!r) return
    if (!r.ok) { setMessage({ type: 'err', text: r.message }); return }
    setMessage({ type: 'ok', text: next ? '已发布，会员现在可以在会员中心查看' : '已下架' })
    const d = await request<{ tour: TourDetail }>(`/admin/tours/${tour.id}`)
    if (d.ok) applyTour(d.data.tour)
  }

  const refreshAssets = async () => {
    if (!tour) return
    const d = await request<{ tour: TourDetail }>(`/admin/tours/${tour.id}`)
    if (d.ok) setTour((prev) => (prev ? { ...prev, draftKey: d.data.tour.draftKey, assets: d.data.tour.assets } : d.data.tour))
  }

  if (loading) return <div className="dash-body"><div className="dash-body__inner"><div className="dash-table__empty">加载中…</div></div></div>

  return (
    <div className="dash-body">
      <div className="dash-body__inner">
        <div className="dash-tour-editor-head">
          <button type="button" className="dash-tour-btn" onClick={() => {
            if (dirty && !window.confirm('有未保存的修改，确定离开？')) return
            setParams({})
          }}><ArrowLeft size={15} /> 返回列表</button>
          <div className="dash-tour-editor-head__title">
            <h2>{tour ? tour.title : '新建 3D 方案'}</h2>
            {tour && <StatusBadge status={tour.status} />}
            {dirty && <span className="dash-tour-dirty">未保存</span>}
          </div>
          <div className="dash-tour-editor-head__actions">
            <button type="button" className="dash-tour-btn" disabled={busy || structureErrors.length > 0} onClick={openPreview}><Eye size={15} /> 预览 3D</button>
            {tour?.status === 1
              ? <button type="button" className="dash-tour-btn" disabled={busy} onClick={() => setStatus(0)}>下架</button>
              : <button type="button" className="dash-tour-btn" disabled={busy || !tour || publishErrors.length > 0} onClick={() => setStatus(1)} title={publishErrors.length ? '请先满足发布条件' : ''}>发布</button>}
            <button type="button" className="dash-tour-btn dash-tour-btn--primary" disabled={busy} onClick={() => save()}>{busy ? '处理中…' : tour ? '保存' : '保存草稿'}</button>
          </div>
        </div>
        {message && <div className={`dash-tour-msg dash-tour-msg--${message.type}`} role="status">{message.text}</div>}

        {!!tour?.revision && <RevisionPanel key={tour.id} tour={tour} request={request} apply={applyTour}
          disabled={busy || dirty} preview={setPreview} updated={updatedDraft} />}
        {/* 1. 基础信息 */}
        <form className="dash-panel" onSubmit={onSubmit}>
          <div className="dash-panel__head">
            <div><span className="dash-panel__eyebrow">Step 1</span><h2>基础信息与会员绑定</h2></div>
            <p>先选择会员并保存草稿，之后才能上传素材。</p>
          </div>
          <div className="dash-notice-form dash-tour-form">
            <label className="dash-tour-field dash-tour-field--wide">
              <span>所属会员 *</span>
              <MemberPicker value={form.userId} label={form.userLabel} request={request}
                onChange={(id, label) => setForm((f) => ({ ...f, userId: id, userLabel: label }))} />
            </label>
            <label className="dash-tour-field dash-tour-field--wide">
              <span>方案标题 *</span>
              <input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="如：Unit 13 — 1:1 沉浸式室内设计" />
            </label>
            <label className="dash-tour-field">
              <span>徽标文字</span>
              <input value={form.badge} maxLength={30} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="如：U13" />
            </label>
            <label className="dash-tour-field dash-tour-field--wide">
              <span>副标题</span>
              <input value={form.subtitle} maxLength={255} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="如：深烟熏胡桃木 × 暖奶白 × 800 哑光砖" />
            </label>
            <label className="dash-tour-field">
              <span>场景类型</span>
              <select value={form.sceneType} onChange={(e) => setForm({ ...form, sceneType: e.target.value as SceneType })}>
                <option value="glb">GLB 模型（Blender / SketchUp 导出）</option>
                <option value="procedural">程序化 JSON 几何（Unit 13 模式，无需 GLB）</option>
                <option value="hybrid">混合模式（GLB + JSON 几何）</option>
              </select>
            </label>
            <label className="dash-tour-field">
              <span>3D 模型{form.sceneType === 'procedural' ? '（程序化无需设置）' : ''}</span>
              <select value={form.modelAssetKey} onChange={(e) => setForm({ ...form, modelAssetKey: e.target.value })} disabled={!tour || form.sceneType === 'procedural'}>
                <option value="">— 未设置 —</option>
                {assets.filter((a) => a.assetType === 'model').map((a) => <option key={a.id} value={a.assetKey}>{a.assetKey}</option>)}
              </select>
            </label>
            <label className="dash-tour-field">
              <span>封面图片</span>
              <select value={form.coverAssetKey} onChange={(e) => setForm({ ...form, coverAssetKey: e.target.value })} disabled={!tour}>
                <option value="">— 未设置 —</option>
                {assets.filter((a) => a.assetType === 'image').map((a) => <option key={a.id} value={a.assetKey}>{a.assetKey}</option>)}
              </select>
            </label>
          </div>
        </form>

        {/* 2. 素材 */}
        <section className="dash-panel">
          <div className="dash-panel__head">
            <div><span className="dash-panel__eyebrow">Step 2</span><h2>素材与 3D 模型</h2></div>
            <p>图片：jpg / png / webp，≤ {MAX_IMAGE_MB}MB，原图保存不压缩。模型：未压缩的 .glb（贴图需打包进文件），≤ {MAX_MODEL_MB}MB。同名素材会被替换。</p>
          </div>
          {tour ? (
            <AssetManager
              tour={tour}
              token={token}
              request={request}
              form={form}
              onSetCover={(key) => setForm((f) => ({ ...f, coverAssetKey: key }))}
              onSetModel={(key) => setForm((f) => ({ ...f, modelAssetKey: key }))}
              onChanged={refreshAssets}
              onMessage={setMessage}
            />
          ) : (
            <div className="dash-member-promo__empty">请先保存草稿</div>
          )}
        </section>

        {/* 3. JSON 配置 */}
        <section className="dash-panel">
          <div className="dash-panel__head">
            <div><span className="dash-panel__eyebrow">Step 3</span><h2><FileJson size={18} /> 场景配置（JSON）</h2></div>
            <p>坐标单位为米（与 glTF 一致）。房间、视角、热点、互动机关、实景图映射、可走区域与小地图均在此配置。</p>
          </div>
          <div className="dash-tour-json-toolbar">
            <button type="button" className="dash-tour-btn" onClick={() => {
              if (configText.trim() && !window.confirm('用基础骨架替换当前配置？')) return
              setConfigText(skeletonText())
            }}>插入基础骨架</button>
            <button type="button" className="dash-tour-btn" onClick={() => {
              if (configText.trim() && !window.confirm('导入 Unit 13（方案 A）示例模板并切换为「程序化 JSON 几何」模式？')) return
              const tpl = buildUnit13PlanATemplate()
              setConfigText(JSON.stringify(tpl, null, 2))
              setForm((f) => ({
                ...f,
                sceneType: 'procedural',
                title: f.title || 'Unit 13（方案 A）— 固定电视墙',
                subtitle: f.subtitle || '一房一厅固定电视墙｜深烟熏胡桃木 × 暖奶白 × 800 哑光砖',
                badge: f.badge || 'U13-A',
              }))
              setMessage({ type: 'ok', text: '已导入 Unit 13（方案 A）示例模板（可先保存草稿并预览 3D；上传对应实景图并设置封面后即可发布）' })
            }}>导入 Unit 13（方案 A）</button>
            <button type="button" className="dash-tour-btn" onClick={() => {
              if (configText.trim() && !window.confirm('导入 Unit 13（方案 B）示例模板并切换为「程序化 JSON 几何」模式？')) return
              const tpl = buildUnit13PlanBTemplate()
              setConfigText(JSON.stringify(tpl, null, 2))
              setForm((f) => ({
                ...f,
                sceneType: 'procedural',
                title: f.title || 'Unit 13（方案 B）— 未来改两房',
                subtitle: f.subtitle || '悬空上柜＋90cm 单人床＋极窄黑框长虹玻璃移门',
                badge: f.badge || 'U13-B',
              }))
              setMessage({ type: 'ok', text: '已导入 Unit 13（方案 B）示例模板（可先保存草稿并预览 3D；上传对应实景图并设置封面后即可发布）' })
            }}>导入 Unit 13（方案 B）</button>
            <button type="button" className="dash-tour-btn" disabled={!!parsed.error} onClick={() => setConfigText(JSON.stringify(parsed.value, null, 2))}>格式化</button>
            <span className={`dash-tour-json-status ${structureErrors.length ? 'is-err' : 'is-ok'}`}>
              {structureErrors.length ? `${structureErrors.length} 个问题` : '✓ 结构有效'}
            </span>
          </div>
          {!parsed.error && parsed.value && typeof parsed.value === 'object' ? (
            <label>对比方案 ID（同一户型与坐标系，留空关闭）
              <input type="number" min="1" step="1" value={(parsed.value as TourSceneConfig).comparisonTourId ?? ''}
                onChange={event => {
                  const id = event.target.value
                  const next = { ...(parsed.value as TourSceneConfig), comparisonTourId: id ? Number(id) : undefined }
                  setConfigText(JSON.stringify(next, null, 2))
                }} />
            </label>
          ) : null}
          {!parsed.error && parsed.value && typeof parsed.value === 'object' && form.sceneType !== 'glb' ? (
            <FinishEditor config={parsed.value as TourSceneConfig} update={next => setConfigText(JSON.stringify(next, null, 2))} />
          ) : null}
          <JsonEditor value={configText} onChange={setConfigText} />
          <div className="dash-tour-checks">
            <ChecklistBlock title="结构校验" items={structureErrors} okText="配置结构有效，可以保存与预览" />
            <ChecklistBlock title="发布条件" items={publishErrors.filter((e) => !structureErrors.includes(e))} okText={structureErrors.length ? '请先修正结构问题' : '已满足发布条件'} />
          </div>
        </section>
      </div>

      {preview && (
        <Suspense fallback={<div className="dash-tour-preview-loading">3D 查看器加载中…</div>}>
          <TourViewer tour={preview} token={token} adminPreview
            onDraftChange={updated => { if (tour?.id === updated.id) setTour(updated)
              else setUpdatedDraft(updated) }} backLabel="关闭预览" onBack={() => setPreview(null)}
            onCapture={preview.id !== tour?.id ? undefined : ({ state, pos, target }) => {
              const next = structuredClone(preview.sceneConfig)
              const pov = next.povs[state.room]?.find(p => p.id === state.povId)
              if (!pov) return
              pov.pos = pos
              pov.target = target
              setConfigText(JSON.stringify(next, null, 2))
              setPreview(null)
              setMessage({ type: 'ok', text: `已更新「${pov.name}」镜头，请保存修改。` })
            }} />
        </Suspense>
      )}
    </div>
  )
}

function ChecklistBlock({ title, items, okText }: { title: string; items: string[]; okText: string }) {
  return (
    <div className="dash-tour-check">
      <h4>{title}</h4>
      {items.length === 0
        ? <p className="is-ok">✓ {okText}</p>
        : <ul>{items.map((e, i) => <li key={i}>{e}</li>)}</ul>}
    </div>
  )
}

// ---------- 会员选择 ----------

type Requester = ReturnType<typeof useAdminApi>['request']

function MemberPicker({ value, label, request, onChange }: {
  value: number | null
  label: string
  request: Requester
  onChange: (id: number | null, label: string) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ id: number; name: string; email: string }[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(async () => {
      const q = new URLSearchParams({ keyword: query.trim(), page: '1', size: '10' })
      const r = await request<{ data: { list: { id: number; name: string; email: string }[] } }>(`/admin/members?${q}`).catch(() => null)
      if (r?.ok) setResults(r.data.data.list || [])
    }, 250)
    return () => window.clearTimeout(t)
  }, [query, open, request])

  if (value && !open) {
    return (
      <div className="dash-tour-member">
        <span>{label}</span>
        <button type="button" onClick={() => { setOpen(true); setQuery('') }}>更换</button>
      </div>
    )
  }
  return (
    <div className="dash-tour-member-search">
      <input
        value={query}
        autoFocus={open}
        onFocus={() => setOpen(true)}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="输入邮箱搜索会员…"
      />
      {open && (
        <div className="dash-tour-member-results">
          {results.length === 0 ? <div className="dash-tour-sub">无匹配会员</div> : results.map((m) => (
            <button key={m.id} type="button" onClick={() => { onChange(m.id, `${m.name}（${m.email}）`); setOpen(false) }}>
              <strong>{m.name}</strong><span>{m.email}</span>
            </button>
          ))}
          {value && <button type="button" className="dash-tour-member-cancel" onClick={() => setOpen(false)}>取消</button>}
        </div>
      )}
    </div>
  )
}

// ---------- 素材管理 ----------

function AssetManager({ tour, token, request, form, onSetCover, onSetModel, onChanged, onMessage }: {
  tour: TourDetail
  token: string
  request: Requester
  form: EditorForm
  onSetCover: (key: string) => void
  onSetModel: (key: string) => void
  onChanged: () => void
  onMessage: (m: { type: 'ok' | 'err'; text: string }) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [customKey, setCustomKey] = useState('')
  const [uploading, setUploading] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return
    const results: string[] = []
    const failures: string[] = []
    for (const [i, file] of files.entries()) {
      const isModel = file.name.toLowerCase().endsWith('.glb')
      const limit = (isModel ? MAX_MODEL_MB : MAX_IMAGE_MB) * 1024 * 1024
      if (file.size > limit) {
        failures.push(`${file.name}：超过 ${isModel ? MAX_MODEL_MB : MAX_IMAGE_MB}MB`)
        continue
      }
      setUploading(`正在上传 ${i + 1}/${files.length}：${file.name}`)
      const fd = new FormData()
      fd.append('file', file)
      if (files.length === 1 && customKey.trim()) fd.append('assetKey', customKey.trim())
      try {
        const r = await request<{ asset: TourAssetMeta }>(`/admin/tours/${tour.id}/assets`, { method: 'POST', body: fd })
        if (r.ok) results.push(r.data.asset.assetKey)
        else failures.push(`${file.name}：${r.status === 413 ? '文件过大' : r.message}`)
      } catch {
        failures.push(`${file.name}：上传失败`)
      }
    }
    setUploading(null)
    setCustomKey('')
    onChanged()
    onMessage(failures.length
      ? { type: 'err', text: `${results.length} 个成功；失败：${failures.join('；')}` }
      : { type: 'ok', text: `已上传 ${results.length} 个素材` })
  }

  const remove = async (asset: TourAssetMeta) => {
    if (!window.confirm(`删除素材「${asset.assetKey}」？`)) return
    const r = await request(`/admin/tours/${tour.id}/assets/${asset.id}`, { method: 'DELETE' })
    onMessage({ type: r.ok ? 'ok' : 'err', text: r.ok ? '素材已删除' : r.message })
    if (r.ok) onChanged()
  }

  const copy = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      setCopied(key)
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500)
    } catch { /* ignore */ }
  }

  return (
    <div className="dash-tour-assets">
      <div className="dash-tour-upload">
        <input ref={inputRef} type="file" multiple hidden accept=".jpg,.jpeg,.png,.webp,.glb" onChange={upload} />
        <button type="button" className="dash-tour-btn dash-tour-btn--primary" disabled={!!uploading} onClick={() => inputRef.current?.click()}>
          <Upload size={15} /> 选择文件上传
        </button>
        <input
          className="dash-tour-upload__key"
          value={customKey}
          maxLength={120}
          onChange={(e) => setCustomKey(e.target.value)}
          placeholder="自定义素材名（可选，仅单个文件时生效，如 living.jpg）"
        />
        {uploading && <span className="dash-tour-sub">{uploading}</span>}
      </div>

      {tour.assets.length === 0 ? (
        <div className="dash-member-promo__empty">暂无素材</div>
      ) : (
        <div className="dash-tour-asset-grid">
          {tour.assets.map((a) => (
            <div key={a.id} className="dash-tour-asset">
              <div className="dash-tour-asset__thumb">
                {a.assetType === 'image'
                  ? <AssetThumb tourId={tour.id} assetKey={a.assetKey} token={token} />
                  : <div className="dash-tour-asset__model"><Box size={28} /><span>GLB</span></div>}
                {form.coverAssetKey === a.assetKey && <span className="dash-tour-asset__flag">封面</span>}
                {form.modelAssetKey === a.assetKey && <span className="dash-tour-asset__flag">当前模型</span>}
              </div>
              <div className="dash-tour-asset__key" title={a.originalName}>{a.assetKey}</div>
              <div className="dash-tour-sub">{formatSize(a.fileSize)} · {a.originalName}</div>
              <div className="dash-tour-asset__actions">
                <button type="button" onClick={() => copy(a.assetKey)}><Copy size={12} /> {copied === a.assetKey ? '已复制' : '复制名称'}</button>
                {a.assetType === 'image'
                  ? <button type="button" onClick={() => onSetCover(a.assetKey)}><ImageIcon size={12} /> 设为封面</button>
                  : <button type="button" onClick={() => onSetModel(a.assetKey)}><Box size={12} /> 设为模型</button>}
                <button type="button" className="is-danger" onClick={() => remove(a)}><Trash2 size={12} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      {(form.coverAssetKey !== (tour.coverAssetKey ?? '') || form.modelAssetKey !== (tour.modelAssetKey ?? '')) && (
        <div className="dash-tour-sub dash-tour-hint">封面 / 模型已更改，请点击右上角「保存」。</div>
      )}
    </div>
  )
}

function AssetThumb({ tourId, assetKey, token }: { tourId: number; assetKey: string; token: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let created: string | null = null
    fetchProtectedImageUrl(tourId, assetKey, token, controller.signal)
      .then((u) => { created = u; setUrl(u) })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => {
      controller.abort()
      if (created) URL.revokeObjectURL(created)
    }
  }, [tourId, assetKey, token])
  if (failed) return <div className="dash-tour-asset__model"><ImageIcon size={24} /><span>加载失败</span></div>
  return url ? <img src={url} alt={assetKey} /> : <div className="dash-tour-asset__model"><span>加载中…</span></div>
}

// ---------- JSON 编辑器（带行号） ----------

function JsonEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const gutterRef = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => value.split('\n').length, [value])
  return (
    <div className="dash-tour-json">
      <div ref={gutterRef} className="dash-tour-json__gutter" aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <textarea
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => { if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop }}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return
          e.preventDefault()
          const el = e.currentTarget
          const { selectionStart: s, selectionEnd: end } = el
          const next = `${value.slice(0, s)}  ${value.slice(end)}`
          onChange(next)
          requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 2 })
        }}
        aria-label="场景配置 JSON"
      />
    </div>
  )
}

export default AdminTours
