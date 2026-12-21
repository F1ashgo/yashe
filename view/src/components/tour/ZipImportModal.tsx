import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { CheckCircle2, Eye, FolderArchive, Upload, X, AlertTriangle, Rocket } from 'lucide-react'
import type { TourDetail } from '../../types/tour'

const MAX_ZIP_MB = 150

export interface ZipPlanReport {
  key: string
  file: string | null
  title: string | null
  subtitle: string | null
  badge: string | null
  sceneType: string
  coverAssetKey: string | null
  modelAssetKey: string | null
  imageCount: number
  modelCount: number
  tourId: number | null
  errors: string[]
  warnings: string[]
}

export interface ZipImportReport {
  dryRun: boolean
  valid: boolean
  projectName: string | null
  plans: ZipPlanReport[]
  errors: string[]
  warnings: string[]
  createdTours: TourDetail[]
}

interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  message: string
  data: T
}

type Requester = <T = Record<string, unknown>>(path: string, init?: RequestInit) => Promise<ApiResult<T>>

interface ZipImportModalProps {
  request: Requester
  initialUserId?: number | null
  onClose: () => void
  onImported: () => void
  onPreview: (tour: TourDetail) => void
  onEdit: (tourId: number) => void
}

function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export default function ZipImportModal({ request, initialUserId, onClose, onImported, onPreview, onEdit }: ZipImportModalProps) {
  const [userId, setUserId] = useState<number | null>(initialUserId ?? null)
  const [userLabel, setUserLabel] = useState(initialUserId ? `会员 #${initialUserId}` : '')
  const [memberQuery, setMemberQuery] = useState('')
  const [memberResults, setMemberResults] = useState<{ id: number; name: string; email: string }[]>([])
  const [memberOpen, setMemberOpen] = useState(false)

  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState<'dryRun' | 'import' | 'publish' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<ZipImportReport | null>(null)
  const [publishSummary, setPublishSummary] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!memberOpen) return
    const t = window.setTimeout(async () => {
      const q = new URLSearchParams({ keyword: memberQuery.trim(), page: '1', size: '10' })
      const r = await request<{ data: { list: { id: number; name: string; email: string }[] } }>(`/admin/members?${q}`).catch(() => null)
      if (r?.ok) setMemberResults(r.data.data.list || [])
    }, 250)
    return () => window.clearTimeout(t)
  }, [memberQuery, memberOpen, request])

  const pickFile = (picked: File | null) => {
    setError(null)
    setReport(null)
    setPublishSummary(null)
    if (!picked) { setFile(null); return }
    if (!picked.name.toLowerCase().endsWith('.zip')) {
      setError('请选择 .zip 格式的方案包')
      return
    }
    if (picked.size > MAX_ZIP_MB * 1024 * 1024) {
      setError(`ZIP 方案包不能超过 ${MAX_ZIP_MB}MB`)
      return
    }
    setFile(picked)
  }

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    pickFile(e.target.files?.[0] ?? null)
    e.target.value = ''
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    pickFile(e.dataTransfer.files?.[0] ?? null)
  }

  const runImport = async (dryRun: boolean) => {
    if (!userId) { setError('请先选择所属会员'); return }
    if (!file) { setError('请先选择 ZIP 方案包'); return }
    setBusy(dryRun ? 'dryRun' : 'import')
    setError(null)
    setPublishSummary(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('userId', String(userId))
      fd.append('dryRun', String(dryRun))
      const r = await request<{ report: ZipImportReport }>('/admin/tours/import-zip', {
        method: 'POST',
        body: fd,
      })
      if (!r.ok) {
        setError(r.status === 413 ? `ZIP 文件超过服务器上传上限（${MAX_ZIP_MB}MB）` : r.message)
        return
      }
      setReport(r.data.report)
      if (!dryRun && r.data.report?.valid) {
        onImported()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '上传失败')
    } finally {
      setBusy(null)
    }
  }

  const publishAll = async () => {
    if (!report?.createdTours?.length) return
    setBusy('publish')
    setError(null)
    const okTitles: string[] = []
    const failed: string[] = []
    for (const tour of report.createdTours) {
      try {
        const r = await request(`/admin/tours/${tour.id}/status?status=1`, { method: 'PATCH' })
        if (r.ok) okTitles.push(tour.title)
        else failed.push(`${tour.title}：${r.message}`)
      } catch (e) {
        failed.push(`${tour.title}：${e instanceof Error ? e.message : '发布失败'}`)
      }
    }
    setBusy(null)
    onImported()
    if (failed.length) {
      setError(`部分发布失败：${failed.join('；')}`)
    }
    if (okTitles.length) {
      setPublishSummary(`已发布 ${okTitles.length} 套方案：${okTitles.join('、')}`)
    }
  }

  const imported = Boolean(report && !report.dryRun && report.valid && report.createdTours.length > 0)

  return (
    <div className="dash-zip-backdrop" role="dialog" aria-modal="true" aria-label="导入 ZIP 3D 方案包">
      <div className="dash-zip-modal">
        <div className="dash-zip-head">
          <div>
            <h3><FolderArchive size={18} /> 导入 ZIP 方案包</h3>
            <p>支持一个项目包含任意数量方案（自动关联多方案对比），导入后默认为草稿供预览。</p>
          </div>
          <button type="button" className="dash-zip-close" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>

        <div className="dash-zip-body">
          {/* 1. 选择会员 */}
          <div className="dash-zip-step">
            <label className="dash-tour-field">
              <span>1. 选择所属会员 *</span>
              {userId && !memberOpen ? (
                <div className="dash-tour-member">
                  <span>{userLabel}</span>
                  <button type="button" disabled={imported} onClick={() => { setMemberOpen(true); setMemberQuery('') }}>更换</button>
                </div>
              ) : (
                <div className="dash-tour-member-search">
                  <input
                    value={memberQuery}
                    onFocus={() => setMemberOpen(true)}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    placeholder="输入姓名或邮箱搜索会员…"
                  />
                  {memberOpen && (
                    <div className="dash-tour-member-results">
                      {memberResults.length === 0 ? <div className="dash-tour-sub">无匹配会员</div> : memberResults.map((m) => (
                        <button key={m.id} type="button" onClick={() => {
                          setUserId(m.id)
                          setUserLabel(`${m.name}（${m.email}）`)
                          setMemberOpen(false)
                        }}>
                          <strong>{m.name}</strong><span>{m.email}</span>
                        </button>
                      ))}
                      {userId && <button type="button" className="dash-tour-member-cancel" onClick={() => setMemberOpen(false)}>取消</button>}
                    </div>
                  )}
                </div>
              )}
            </label>
          </div>

          {/* 2. 选择 ZIP */}
          {!imported && (
            <div className="dash-zip-step">
              <div className="dash-tour-field"><span>2. 上传项目 ZIP 包（含 manifest.json、plans/、images/ 等，最大 {MAX_ZIP_MB}MB）</span></div>
              <input ref={inputRef} type="file" accept=".zip,application/zip" hidden onChange={onFileChange} />
              <div
                className={`dash-zip-drop${dragging ? ' is-drag' : ''}`}
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                <Upload size={22} />
                {file ? (
                  <div>
                    <strong>{file.name}</strong>
                    <div className="dash-tour-sub">{formatSize(file.size)} · 点击可重新选择</div>
                  </div>
                ) : (
                  <div>
                    <strong>点击选择或拖拽 ZIP 文件到此处</strong>
                    <div className="dash-tour-sub">支持 1 套或多套方案同包导入</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && <div className="dash-tour-msg dash-tour-msg--err" role="alert">{error}</div>}
          {publishSummary && <div className="dash-tour-msg dash-tour-msg--ok" role="status">{publishSummary}</div>}

          {/* 3. 预检 / 导入报告 */}
          {report && (
            <div className="dash-zip-report">
              <div className={`dash-zip-status ${report.valid ? 'is-ok' : 'is-err'}`}>
                {report.valid ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                <span>
                  {report.projectName ? `项目「${report.projectName}」· ` : ''}
                  {report.dryRun
                    ? (report.valid ? `预检通过（共 ${report.plans.length} 套方案）` : '预检发现以下问题，请修正后重试')
                    : (report.valid ? `已成功导入 ${report.createdTours.length} 套草稿方案` : '导入失败')}
                </span>
              </div>

              {report.errors.length > 0 && (
                <ul className="dash-zip-errors">
                  {report.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              )}

              {report.plans.length > 0 && (
                <div className="dash-zip-plans">
                  {report.plans.map((p, idx) => {
                    const created = p.tourId ? report.createdTours.find((t) => t.id === p.tourId) : undefined
                    return (
                      <div key={p.key || idx} className={`dash-zip-plan${p.errors.length ? ' has-err' : ''}`}>
                        <div className="dash-zip-plan__head">
                          <div>
                            <div className="dash-tour-title">
                              {p.badge && <span className="dash-tour-badge">{p.badge}</span>}
                              {p.title || p.key}
                            </div>
                            <div className="dash-tour-sub">
                              类型：{p.sceneType} · 图片：{p.imageCount} 张 · 模型：{p.modelCount} 个
                              {p.coverAssetKey ? ` · 封面：${p.coverAssetKey}` : ''}
                            </div>
                          </div>
                          {created && (
                            <div className="dash-tour-actions">
                              <button type="button" onClick={() => onPreview(created)}><Eye size={13} /> 预览</button>
                              <button type="button" onClick={() => onEdit(created.id)}>编辑</button>
                            </div>
                          )}
                        </div>
                        {p.errors.length > 0 && (
                          <ul className="dash-zip-errors">{p.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
                        )}
                        {p.warnings.length > 0 && (
                          <ul className="dash-zip-warnings">{p.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="dash-zip-foot">
          {!imported ? (
            <>
              <button type="button" className="dash-tour-btn" onClick={onClose}>取消</button>
              <button
                type="button"
                className="dash-tour-btn"
                disabled={!userId || !file || busy !== null}
                onClick={() => runImport(true)}
              >
                {busy === 'dryRun' ? '预检中…' : '预检 ZIP'}
              </button>
              <button
                type="button"
                className="dash-tour-btn dash-tour-btn--primary"
                disabled={!userId || !file || busy !== null || (report !== null && !report.valid)}
                onClick={() => runImport(false)}
              >
                {busy === 'import' ? '正在导入…' : '确认导入为草稿'}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="dash-tour-btn" onClick={onClose}>完成并关闭</button>
              {!publishSummary && (
                <button
                  type="button"
                  className="dash-tour-btn dash-tour-btn--primary"
                  disabled={busy !== null}
                  onClick={publishAll}
                >
                  <Rocket size={14} /> {busy === 'publish' ? '发布中…' : `一键发布全部 ${report?.createdTours.length ?? 0} 套方案`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
