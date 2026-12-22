import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Check, ImagePlus, MapPin, Pencil, Send, Trash2, X } from 'lucide-react'
import { API_BASE_URL } from '../../config/api'
import type { AnnotationCategory, AnnotationStatus, TourAnnotation, Vec3 } from '../../types/tour'
import type { ViewSnapshot } from './engine/TourEngine'

export const ANNOTATION_CATEGORIES: { value: AnnotationCategory; label: string }[] = [
  { value: 'material', label: '材质' },
  { value: 'size', label: '尺寸' },
  { value: 'layout', label: '布局' },
  { value: 'lighting', label: '灯光' },
  { value: 'other', label: '其他' },
]

export const ANNOTATION_CATEGORY_MAP: Record<AnnotationCategory, string> = {
  material: '材质',
  size: '尺寸',
  layout: '布局',
  lighting: '灯光',
  other: '其他',
}

export const ANNOTATION_STATUS_MAP: Record<AnnotationStatus, string> = {
  open: '待处理',
  in_progress: '处理中',
  resolved: '已解决',
}

const GUEST_EDIT_TOKENS_KEY = 'yashe_guest_ann_tokens'

function readGuestEditTokens(): Record<string, string> {
  try {
    const raw = localStorage.getItem(GUEST_EDIT_TOKENS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function getGuestEditToken(annId: number): string | null {
  return readGuestEditTokens()[String(annId)] ?? null
}

function saveGuestEditToken(annId: number, editToken: string) {
  try {
    const map = readGuestEditTokens()
    map[String(annId)] = editToken
    localStorage.setItem(GUEST_EDIT_TOKENS_KEY, JSON.stringify(map))
  } catch { /* ignore */ }
}

function removeGuestEditToken(annId: number) {
  try {
    const map = readGuestEditTokens()
    delete map[String(annId)]
    localStorage.setItem(GUEST_EDIT_TOKENS_KEY, JSON.stringify(map))
  } catch { /* ignore */ }
}

export async function fetchAnnotationPhotoUrl(
  tourId: number,
  annotationId: number,
  token: string,
  signal?: AbortSignal,
  shareToken?: string,
): Promise<string> {
  const url = shareToken
    ? `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken)}/plans/${tourId}/annotations/${annotationId}/photo`
    : `${API_BASE_URL}/tours/${tourId}/annotations/${annotationId}/photo`
  const headers: Record<string, string> = shareToken ? {} : { Authorization: `Bearer ${token}` }
  const res = await fetch(url, { headers, signal })
  if (!res.ok) throw new Error('无法加载参考图')
  return URL.createObjectURL(await res.blob())
}

export function AnnotationPhotoThumb({
  tourId,
  annotationId,
  token,
  shareToken,
  cacheKey,
  onZoom,
}: {
  tourId: number
  annotationId: number
  token: string
  shareToken?: string
  cacheKey?: string
  onZoom?: (url: string) => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    let created: string | null = null
    fetchAnnotationPhotoUrl(tourId, annotationId, token, controller.signal, shareToken)
      .then((u) => { created = u; setUrl(u) })
      .catch(() => {})
    return () => {
      controller.abort()
      if (created) URL.revokeObjectURL(created)
    }
  }, [tourId, annotationId, token, shareToken, cacheKey])

  if (!url) return null
  return (
    <button type="button" className="tv-ann-photo" onClick={() => onZoom?.(url)}>
      <img src={url} alt="批注参考图" />
    </button>
  )
}

export type PendingNote = { category: AnnotationCategory; content: string; photo: File | null }

interface AnnotationDraftModalProps {
  pending?: PendingNote
  onRetry: (note: PendingNote) => void
  revision: number
  tourId: number
  token: string
  shareToken?: string
  draft: { pos: Vec3; view: ViewSnapshot }
  onCancel: () => void
  onCreated: (created: TourAnnotation) => void
}

export function AnnotationDraftModal({ pending, onRetry, revision, tourId, token, shareToken, draft, onCancel, onCreated }: AnnotationDraftModalProps) {
  const [category, setCategory] = useState<AnnotationCategory>(pending?.category ?? 'material')
  const [content, setContent] = useState(pending?.content ?? '')
  const [photo, setPhoto] = useState<File | null>(pending?.photo ?? null)
  const [stale, setStale] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!photo) { setPreviewUrl(null); return }
    const u = URL.createObjectURL(photo)
    setPreviewUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])

  const onPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null
    e.target.value = ''
    setError(null)
    if (!f) { setPhoto(null); return }
    if (f.size > 10 * 1024 * 1024) {
      setError('参考图不能超过 10MB')
      return
    }
    setPhoto(f)
  }

  const submit = async () => {
    const trimmed = content.trim()
    if (!trimmed) { setError('请填写批注内容'); return }
    setBusy(true)
    setError(null)
    try {
      const payload = { revision,
        category,
        content: trimmed,
        pos: draft.pos,
        cameraPos: draft.view.pos,
        cameraTarget: draft.view.target,
        roomKey: draft.view.state.room,
        povId: draft.view.state.povId,
        isBird: draft.view.state.isBird,
        lighting: draft.view.state.lighting,
      }
      const fd = new FormData()
      fd.append('payload', JSON.stringify(payload))
      if (photo) fd.append('photo', photo)
      const url = shareToken
        ? `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken)}/plans/${tourId}/annotations`
        : `${API_BASE_URL}/tours/${tourId}/annotations`
      const headers: Record<string, string> = shareToken ? {} : { Authorization: `Bearer ${token}` }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: fd,
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 409) setStale(true)
      if (!res.ok) throw new Error(json.message || '提交失败')
      const created = json.data.annotation as TourAnnotation
      if (shareToken && typeof json.data?.editToken === 'string' && json.data.editToken) {
        saveGuestEditToken(created.id, json.data.editToken)
      }
      onCreated(created)
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="tv-ann-modal-wrap" onClick={onCancel}>
      <div className="tv-ann-modal tv-glass" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="添加 3D 批注">
        <div className="tv-drawer__title">
          <span><MapPin size={14} /> 添加空间批注</span>
          <button type="button" className="tv-close" onClick={onCancel} aria-label="关闭"><X size={16} /></button>
        </div>

        <div className="tv-ann-cats">
          {ANNOTATION_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={`tv-ann-cat${category === c.value ? ' is-active' : ''}`}
              onClick={() => setCategory(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <textarea
          className="tv-ann-textarea"
          rows={4}
          maxLength={1000}
          placeholder="描述您对此位置的修改意见、尺寸疑问或材质偏好…"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          autoFocus
        />

        <div className="tv-ann-upload-row">
          <label className="tv-ann-upload-btn">
            <ImagePlus size={14} /> {photo ? '更换参考图' : '附参考图（可选）'}
            <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={onPhotoChange} />
          </label>
          {photo && (
            <button type="button" className="tv-ann-remove-photo" onClick={() => setPhoto(null)}>移除</button>
          )}
        </div>
        {previewUrl && (
          <div className="tv-ann-draft-preview">
            <img src={previewUrl} alt="预览" />
          </div>
        )}

        {error && <div className="tv-ann-err">{error}</div>}

        <div className="tv-ann-modal-foot">
          <button type="button" className="tv-back" onClick={onCancel}>取消</button>
          {stale ? <button type="button" className="tv-primary" onClick={() => onRetry({ category, content, photo })}>
            保留内容，前往最新版重新选点
          </button> : <button type="button" className="tv-primary" disabled={busy} onClick={submit}>
            <Send size={13} /> {busy ? '提交中…' : '提交批注'}
          </button>}
        </div>
      </div>
    </div>
  )
}

interface AnnotationDrawerProps {
  revision: number
  latest: number
  onVersion: (rev: number, ann: TourAnnotation) => void
  onReposition?: (ann: TourAnnotation) => void
  tourId: number
  token: string
  shareToken?: string
  guestMode?: boolean
  allowComments?: boolean
  annotations: TourAnnotation[]
  selectedId: number | null
  showResolved: boolean
  adminPreview?: boolean
  onToggleShowResolved: (v: boolean) => void
  onSelect: (ann: TourAnnotation) => void
  onUpdated: (ann: TourAnnotation) => void
  onDeleted: (id: number) => void
  onZoomPhoto: (url: string) => void
  onClose: () => void
}

export function AnnotationDrawer({
  tourId,
  token,
  shareToken,
  guestMode,
  allowComments = true, revision, latest, onVersion, onReposition,
  annotations,
  selectedId,
  showResolved,
  adminPreview,
  onToggleShowResolved,
  onSelect,
  onUpdated,
  onDeleted,
  onZoomPhoto,
  onClose,
}: AnnotationDrawerProps) {
  const [filter, setFilter] = useState<'all' | AnnotationStatus>('all')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editText, setEditText] = useState('')
  const [editCat, setEditCat] = useState<AnnotationCategory>('other')
  const [editPhoto, setEditPhoto] = useState<File | null>(null)
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null)
  const [editRemovePhoto, setEditRemovePhoto] = useState(false)
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  useEffect(() => {
    if (selectedId == null) return
    const target = annotations.find((a) => a.id === selectedId)
    if (target && filter !== 'all' && target.status !== filter) {
      setFilter('all')
      return
    }
    const raf = requestAnimationFrame(() => {
      cardRefs.current.get(selectedId)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return () => cancelAnimationFrame(raf)
  }, [selectedId, filter, annotations])

  useEffect(() => {
    if (!editPhoto) { setEditPhotoPreview(null); return }
    const u = URL.createObjectURL(editPhoto)
    setEditPhotoPreview(u)
    return () => URL.revokeObjectURL(u)
  }, [editPhoto])

  const startEdit = (ann: TourAnnotation) => {
    setEditingId(ann.id)
    setEditText(ann.content)
    setEditCat(ann.category)
    setEditPhoto(null)
    setEditRemovePhoto(false)
    setErr(null)
  }

  const onEditPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null
    e.target.value = ''
    setErr(null)
    if (!f) { setEditPhoto(null); return }
    if (f.size > 10 * 1024 * 1024) {
      setErr('参考图不能超过 10MB')
      return
    }
    setEditPhoto(f)
    setEditRemovePhoto(false)
  }

  const visible = annotations.filter((a) => filter === 'all' || a.status === filter)

  const saveClientEdit = async (ann: TourAnnotation) => {
    if (!editText.trim()) return
    setBusyId(ann.id)
    setErr(null)
    try {
      const fd = new FormData()
      fd.append('payload', JSON.stringify({ revision,
        content: editText.trim(),
        category: editCat,
        removePhoto: editRemovePhoto,
      }))
      if (editPhoto) fd.append('photo', editPhoto)
      const isGuest = Boolean(guestMode && shareToken)
      const url = isGuest
        ? `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken!)}/plans/${tourId}/annotations/${ann.id}`
        : `${API_BASE_URL}/tours/${tourId}/annotations/${ann.id}`
      const headers: Record<string, string> = isGuest
        ? { 'X-Guest-Edit-Token': getGuestEditToken(ann.id) || '' }
        : { Authorization: `Bearer ${token}` }
      const res = await fetch(url, {
        method: 'PUT',
        headers,
        body: fd,
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || '更新失败')
      onUpdated(json.data.annotation as TourAnnotation)
      setEditingId(null)
      setEditPhoto(null)
      setEditRemovePhoto(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '更新失败')
    } finally {
      setBusyId(null)
    }
  }

  const removeAnn = async (ann: TourAnnotation) => {
    if (!window.confirm('确定删除这条批注？')) return
    setBusyId(ann.id)
    setErr(null)
    try {
      const isGuest = Boolean(guestMode && shareToken)
      const url = adminPreview
        ? `${API_BASE_URL}/admin/tour-annotations/${ann.id}`
        : isGuest
          ? `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken!)}/plans/${tourId}/annotations/${ann.id}`
          : `${API_BASE_URL}/tours/${tourId}/annotations/${ann.id}`
      const headers: Record<string, string> = isGuest
        ? { 'X-Guest-Edit-Token': getGuestEditToken(ann.id) || '' }
        : { Authorization: `Bearer ${token}` }
      const res = await fetch(url, { method: 'DELETE', headers })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || '删除失败')
      if (isGuest) removeGuestEditToken(ann.id)
      onDeleted(ann.id)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '删除失败')
    } finally {
      setBusyId(null)
    }
  }

  const submitAdminReview = async (ann: TourAnnotation, nextStatus: AnnotationStatus) => {
    setBusyId(ann.id)
    setErr(null)
    try {
      const reply = replyDrafts[ann.id] !== undefined ? replyDrafts[ann.id] : (ann.adminReply ?? '')
      const res = await fetch(`${API_BASE_URL}/admin/tour-annotations/${ann.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus, adminReply: reply }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.message || '审阅保存失败')
      onUpdated(json.data.annotation as TourAnnotation)
    } catch (e) {
      setErr(e instanceof Error ? e.message : '审阅保存失败')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="tv-drawer tv-ann-drawer tv-glass">
      <div className="tv-drawer__title">
        <span><MapPin size={14} /> 方案批注（{annotations.length}）</span>
        <button type="button" className="tv-close" onClick={onClose} aria-label="关闭">✕</button>
      </div>

      <div className="tv-ann-filters">
        {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
          <button
            key={st}
            type="button"
            className={`tv-ann-filter${filter === st ? ' is-active' : ''}`}
            onClick={() => setFilter(st)}
          >
            {st === 'all' ? '全部' : ANNOTATION_STATUS_MAP[st]}
          </button>
        ))}
      </div>

      <label className="tv-ann-toggle-resolved">
        <input type="checkbox" checked={showResolved} onChange={(e) => onToggleShowResolved(e.target.checked)} />
        <span>在 3D 中显示已解决标注</span>
      </label>

      {err && <div className="tv-ann-err">{err}</div>}

      {visible.length === 0 ? (
        <div className="tv-ann-empty">暂无批注{!adminPreview && allowComments ? '，可点击顶栏「批注模式」在 3D 中点选位置留言' : ''}</div>
      ) : (
        <div className="tv-ann-list">
          {visible.map((ann) => {
            const idx = annotations.findIndex((x) => x.id === ann.id) + 1
            const isSelected = selectedId === ann.id
            const isEditing = editingId === ann.id
            const replyVal = replyDrafts[ann.id] ?? ann.adminReply ?? ''
            return (
              <div
                key={ann.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(ann.id, el)
                  else cardRefs.current.delete(ann.id)
                }}
                className={`tv-ann-card is-${ann.status}${isSelected ? ' is-selected' : ''}`}
                onClick={() => onSelect(ann)}
              >
                <div className="tv-ann-card__head">
                  <span>V{ann.originRevision ?? 1}</span><span className={`tv-ann-num is-${ann.status}`}>#{idx}</span>
                  <span className="tv-ann-cat-pill">{ANNOTATION_CATEGORY_MAP[ann.category] || '其他'}</span>
                  <span className={`tv-ann-st is-${ann.status}`}>{ANNOTATION_STATUS_MAP[ann.status]}</span>
                  <span className="tv-ann-time">{ann.createdAt?.replace('T', ' ').slice(5, 16)}</span>
                </div>

                {isEditing ? (
                  <div className="tv-ann-edit-box" onClick={(e) => e.stopPropagation()}>
                    <div className="tv-ann-cats">
                      {ANNOTATION_CATEGORIES.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          className={`tv-ann-cat${editCat === c.value ? ' is-active' : ''}`}
                          onClick={() => setEditCat(c.value)}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      className="tv-ann-textarea"
                      rows={3}
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                    />
                    <div className="tv-ann-upload-row">
                      <label className="tv-ann-upload-btn">
                        <ImagePlus size={13} /> {(editPhoto || (ann.hasPhoto && !editRemovePhoto)) ? '更换参考图' : '添加参考图'}
                        <input type="file" accept=".jpg,.jpeg,.png,.webp" hidden onChange={onEditPhotoChange} />
                      </label>
                      {editPhoto && (
                        <button type="button" className="tv-ann-remove-photo" onClick={() => setEditPhoto(null)}>取消新图</button>
                      )}
                      {!editPhoto && ann.hasPhoto && !editRemovePhoto && (
                        <button type="button" className="tv-ann-remove-photo" onClick={() => setEditRemovePhoto(true)}>移除图片</button>
                      )}
                      {!editPhoto && ann.hasPhoto && editRemovePhoto && (
                        <button type="button" className="tv-ann-remove-photo" onClick={() => setEditRemovePhoto(false)}>撤销移除</button>
                      )}
                    </div>
                    {editPhotoPreview && (
                      <div className="tv-ann-draft-preview">
                        <img src={editPhotoPreview} alt="新参考图预览" />
                      </div>
                    )}
                    {!editPhotoPreview && ann.hasPhoto && !editRemovePhoto && (
                      <AnnotationPhotoThumb tourId={tourId} annotationId={ann.id} token={token} shareToken={shareToken} cacheKey={ann.updatedAt} onZoom={onZoomPhoto} />
                    )}
                    <div className="tv-ann-card__actions">
                      <button type="button" onClick={() => { setEditingId(null); setEditPhoto(null); setEditRemovePhoto(false) }}>取消</button>
                      <button type="button" className="is-accent" disabled={busyId === ann.id} onClick={() => saveClientEdit(ann)}>
                        <Check size={12} /> 保存
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="tv-ann-content">{ann.content}</p>
                )}

                {!isEditing && ann.hasPhoto && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <AnnotationPhotoThumb tourId={tourId} annotationId={ann.id} token={token} shareToken={shareToken} cacheKey={ann.updatedAt} onZoom={onZoomPhoto} />
                  </div>
                )}

                {ann.adminReply && !adminPreview && (
                  <div className="tv-ann-reply">
                    <div className="tv-ann-reply__label">设计师回复{ann.reviewerName ? ` · ${ann.reviewerName}` : ''}</div>
                    <p>{ann.adminReply}</p>
                  </div>
                )}

                <div className="tv-history-links" onClick={e => e.stopPropagation()}>
                  {ann.unplaced && <small>本版位置待核对</small>}
                  {onReposition && <button type="button" onClick={() => onReposition(ann)}>在草稿中重新定位</button>}
                  {!adminPreview && revision !== (ann.originRevision ?? 1) &&
                    <button type="button" onClick={() => onVersion(ann.originRevision ?? 1, ann)}>查看原版 V{ann.originRevision ?? 1}</button>}
                  {!adminPreview && revision !== latest && <button type="button" onClick={() => onVersion(latest, ann)}>查看最新 V{latest}</button>}
                  {(ann.reviews?.length ?? 0) > 1 && <details><summary>回复记录</summary>
                    {ann.reviews?.map((event,i) => <p key={i}>V{event.revision} · {event.date.slice(0,10)} · {event.reply || event.status}</p>)}
                  </details>}
                </div>
                {!adminPreview && allowComments && (ann.originRevision ?? 1) === revision && ann.status === 'open' && !isEditing && (!guestMode || (allowComments && Boolean(getGuestEditToken(ann.id)))) && (
                  <div className="tv-ann-card__actions" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => startEdit(ann)}>
                      <Pencil size={12} /> 编辑
                    </button>
                    <button type="button" className="is-danger" disabled={busyId === ann.id} onClick={() => removeAnn(ann)}>
                      <Trash2 size={12} /> 删除
                    </button>
                  </div>
                )}

                {adminPreview && (
                  <div className="tv-ann-admin-box" onClick={(e) => e.stopPropagation()}>
                    <textarea
                      className="tv-ann-textarea"
                      rows={2}
                      placeholder="输入设计师回复…"
                      value={replyVal}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [ann.id]: e.target.value }))}
                    />
                    <div className="tv-ann-card__actions">
                      <button type="button" disabled={busyId === ann.id} onClick={() => submitAdminReview(ann, 'in_progress')}>
                        处理中
                      </button>
                      <button type="button" className="is-accent" disabled={busyId === ann.id} onClick={() => submitAdminReview(ann, 'resolved')}>
                        <Check size={12} /> 已解决
                      </button>
                      {ann.status !== 'open' && (
                        <button type="button" disabled={busyId === ann.id} onClick={() => submitAdminReview(ann, 'open')}>
                          重开
                        </button>
                      )}
                      <button type="button" className="is-danger" disabled={busyId === ann.id} onClick={() => removeAnn(ann)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
