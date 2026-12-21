import { useCallback, useEffect, useState } from 'react'
import { Check, Compass, RefreshCw, Search, Trash2 } from 'lucide-react'
import type { AnnotationStatus, TourAnnotation } from '../../types/tour'
import { ANNOTATION_CATEGORY_MAP, ANNOTATION_STATUS_MAP, AnnotationPhotoThumb } from './AnnotationOverlay'

interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  message: string
  data: T
}

type Requester = <T = Record<string, unknown>>(path: string, init?: RequestInit) => Promise<ApiResult<T>>

interface AdminTourAnnotationsProps {
  token: string
  request: Requester
  initialTourId?: number | null
  onClearTourFilter?: () => void
  onLocateIn3D: (tourId: number, annotationId: number) => void
  onCountChanged?: (openCount: number) => void
}

const PAGE_SIZE = 20

export default function AdminTourAnnotations({
  token,
  request,
  initialTourId,
  onClearTourFilter,
  onLocateIn3D,
  onCountChanged,
}: AdminTourAnnotationsProps) {
  const [status, setStatus] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [list, setList] = useState<TourAnnotation[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [lightbox, setLightbox] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams({ keyword: keyword.trim(), page: String(page), size: String(PAGE_SIZE) })
      if (status) q.set('status', status)
      if (initialTourId) q.set('tourId', String(initialTourId))
      const r = await request<{ data: { list: TourAnnotation[]; total: number; openCount: number } }>(`/admin/tour-annotations?${q}`)
      if (!r.ok) throw new Error(r.message)
      setList(r.data.data.list || [])
      setTotal(r.data.data.total || 0)
      onCountChanged?.(r.data.data.openCount ?? 0)
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : '加载批注失败' })
    } finally {
      setLoading(false)
    }
  }, [keyword, page, status, initialTourId, request, onCountChanged])

  useEffect(() => {
    const t = window.setTimeout(load, 200)
    return () => window.clearTimeout(t)
  }, [load])

  const submitReview = async (ann: TourAnnotation, nextStatus: AnnotationStatus) => {
    setBusyId(ann.id)
    setMessage(null)
    try {
      const adminReply = replyDrafts[ann.id] !== undefined ? replyDrafts[ann.id] : (ann.adminReply ?? '')
      const r = await request<{ annotation: TourAnnotation }>(`/admin/tour-annotations/${ann.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, adminReply }),
      })
      if (!r.ok) throw new Error(r.message)
      setMessage({ type: 'ok', text: `已更新为「${ANNOTATION_STATUS_MAP[nextStatus]}」` })
      load()
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : '保存失败' })
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (ann: TourAnnotation) => {
    if (!window.confirm('确定删除该条客户批注？')) return
    setBusyId(ann.id)
    try {
      const r = await request(`/admin/tour-annotations/${ann.id}`, { method: 'DELETE' })
      if (!r.ok) throw new Error(r.message)
      setMessage({ type: 'ok', text: '批注已删除' })
      load()
    } catch (e) {
      setMessage({ type: 'err', text: e instanceof Error ? e.message : '删除失败' })
    } finally {
      setBusyId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="dash-ann-inbox">
      <div className="dash-tour-toolbar dash-ann-toolbar">
        <div className="dash-search dash-promo-filters__search">
          <Search size={18} />
          <input
            value={keyword}
            onChange={(e) => { setKeyword(e.target.value); setPage(1) }}
            placeholder="搜索批注内容 / 回复 / 方案名 / 会员…"
          />
        </div>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="批注状态筛选">
          <option value="">全部状态</option>
          <option value="open">待处理</option>
          <option value="in_progress">处理中</option>
          <option value="resolved">已解决</option>
        </select>
        <button type="button" className="dash-tour-btn" onClick={load} title="刷新"><RefreshCw size={15} /></button>
      </div>

      {initialTourId && (
        <div className="dash-tour-chip">
          仅显示方案 #{initialTourId} 的批注
          <button type="button" onClick={onClearTourFilter}>查看全部方案</button>
        </div>
      )}
      {message && <div className={`dash-tour-msg dash-tour-msg--${message.type}`} role="status">{message.text}</div>}

      {loading ? (
        <div className="dash-table__empty">加载中…</div>
      ) : list.length === 0 ? (
        <div className="dash-table__empty">暂无客户批注</div>
      ) : (
        <div className="dash-ann-list">
          {list.map((ann) => {
            const replyVal = replyDrafts[ann.id] ?? ann.adminReply ?? ''
            return (
              <div key={ann.id} className={`dash-ann-card is-${ann.status}`}>
                <div className="dash-ann-card__head">
                  <div className="dash-ann-card__meta">
                    <span className={`dash-ann-pill is-${ann.status}`}>{ANNOTATION_STATUS_MAP[ann.status]}</span>
                    <span className="dash-ann-cat">{ANNOTATION_CATEGORY_MAP[ann.category] || '其他'}</span>
                    <strong>{ann.tourTitle || `方案 #${ann.tourId}`}</strong>
                    {ann.tourBadge && <span className="dash-tour-badge">{ann.tourBadge}</span>}
                    <span className="dash-tour-sub">
                      {ann.userName || `会员 #${ann.userId}`}
                      {ann.userEmail ? `（${ann.userEmail}）` : ''} · {ann.createdAt?.replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>
                  <div className="dash-tour-actions">
                    <button type="button" onClick={() => onLocateIn3D(ann.tourId, ann.id)}>
                      <Compass size={13} /> 在 3D 中定位
                    </button>
                    <button type="button" className="is-danger" disabled={busyId === ann.id} onClick={() => remove(ann)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="dash-ann-card__body">
                  <p className="dash-ann-content">{ann.content}</p>
                  {ann.hasPhoto && (
                    <div className="dash-ann-photo">
                      <AnnotationPhotoThumb tourId={ann.tourId} annotationId={ann.id} token={token} onZoom={setLightbox} />
                    </div>
                  )}
                </div>

                <div className="dash-ann-reply-row">
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="填写设计师回复（会员可在 3D 批注点直接看到）…"
                    value={replyVal}
                    onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [ann.id]: e.target.value }))}
                  />
                  <div className="dash-ann-reply-actions">
                    <button type="button" className="dash-tour-btn" disabled={busyId === ann.id} onClick={() => submitReview(ann, 'in_progress')}>
                      标记处理中
                    </button>
                    <button type="button" className="dash-tour-btn dash-tour-btn--primary" disabled={busyId === ann.id} onClick={() => submitReview(ann, 'resolved')}>
                      <Check size={14} /> 保存并标记已解决
                    </button>
                    {ann.status !== 'open' && (
                      <button type="button" className="dash-tour-btn" disabled={busyId === ann.id} onClick={() => submitReview(ann, 'open')}>
                        重新打开
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="dash-pagination">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
          <span>{page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      )}

      {lightbox && (
        <div className="tv-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="批注参考图放大">
          <img src={lightbox} alt="批注参考图" />
        </div>
      )}
    </div>
  )
}
