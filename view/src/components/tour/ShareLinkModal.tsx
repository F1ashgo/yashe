import { useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, RefreshCw, Share2, Trash2, X } from 'lucide-react'
import type { TourSummary } from '../../types/tour'

export interface ShareLinkView {
  tourId: number
  shareToken: string
  allowComments: boolean
  expiresAt: string | null
  expired: boolean
  createdAt: string | null
  updatedAt: string | null
}

type ExpiryOption = '7' | '30' | 'never'

interface ShareLinkModalProps {
  tour: TourSummary
  request: <T = Record<string, unknown>>(
    path: string,
    init?: RequestInit,
  ) => Promise<{ ok: boolean; status: number; message: string; data: T }>
  onClose: () => void
}

function inferExpiryOption(expiresAt: string | null): ExpiryOption {
  if (!expiresAt) return 'never'
  const diffDays = (new Date(expiresAt).getTime() - Date.now()) / (24 * 3600 * 1000)
  return diffDays <= 10 ? '7' : '30'
}

function formatExpiry(expiresAt: string | null, expired: boolean) {
  if (!expiresAt) return '永久有效'
  const formatted = expiresAt.replace('T', ' ').slice(0, 16)
  return expired ? `已过期（${formatted}）` : `有效期至 ${formatted}`
}

export default function ShareLinkModal({ tour, request, onClose }: ShareLinkModalProps) {
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [share, setShare] = useState<ShareLinkView | null>(null)
  const [expiry, setExpiry] = useState<ExpiryOption>('30')
  const [allowComments, setAllowComments] = useState(true)
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    request<{ share: ShareLinkView | null }>(`/admin/tours/${tour.id}/share`)
      .then((r) => {
        if (cancelled) return
        if (!r.ok) {
          setMsg({ type: 'err', text: r.message })
          return
        }
        const s = r.data.share ?? null
        setShare(s)
        if (s) {
          setAllowComments(s.allowComments)
          setExpiry(inferExpiryOption(s.expiresAt))
        }
      })
      .catch((e) => {
        if (!cancelled) setMsg({ type: 'err', text: e instanceof Error ? e.message : '加载失败' })
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [tour.id, request])

  const shareUrl = share ? `${window.location.origin}/share/tour/${share.shareToken}` : ''

  const saveShare = async (regenerate = false) => {
    if (regenerate && !window.confirm('重置后原分享链接将立即失效，确定生成新链接？')) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await request<{ share: ShareLinkView }>(`/admin/tours/${tour.id}/share`, {
        method: 'POST',
        body: JSON.stringify({
          allowComments,
          expiryDays: expiry === 'never' ? null : Number(expiry),
          regenerate,
        }),
      })
      if (!r.ok) throw new Error(r.message)
      setShare(r.data.share)
      setMsg({
        type: 'ok',
        text: regenerate ? '已重置为新的分享链接' : share ? '分享设置已保存' : '分享链接已生成',
      })
    } catch (e) {
      setMsg({ type: 'err', text: e instanceof Error ? e.message : '保存失败' })
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    if (!window.confirm('撤销后外部访客将无法通过该链接访问此 3D 方案，确定撤销？')) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await request(`/admin/tours/${tour.id}/share`, { method: 'DELETE' })
      if (!r.ok) throw new Error(r.message)
      setShare(null)
      setMsg({ type: 'ok', text: '分享链接已撤销' })
    } catch (e) {
      setMsg({ type: 'err', text: e instanceof Error ? e.message : '撤销失败' })
    } finally {
      setBusy(false)
    }
  }

  const copyUrl = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setMsg({ type: 'err', text: '复制失败，请手动选中链接复制' })
    }
  }

  return (
    <div className="dash-zip-backdrop" onClick={onClose}>
      <div className="dash-zip-modal dash-share-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="公开分享链接">
        <div className="dash-zip-head">
          <div>
            <h3><Share2 size={17} /> 公开分享链接</h3>
            <p>{tour.badge ? `${tour.badge} · ` : ''}{tour.title}</p>
          </div>
          <button type="button" className="dash-zip-close" onClick={onClose} aria-label="关闭"><X size={18} /></button>
        </div>

        <div className="dash-zip-body">
          <div className="dash-share-note">
            持有链接的访客无需登录即可查看本方案及关联对比方案（草稿状态也可访问）；开启批注后，访客可在 3D 空间点选留言，留言将显示为「访客」。
          </div>

          {msg && <div className={`dash-tour-msg dash-tour-msg--${msg.type}`}>{msg.text}</div>}

          {loading ? (
            <div className="dash-share-loading">正在读取分享配置…</div>
          ) : (
            <>
              {share && (
                <div className="dash-share-box">
                  <div className="dash-share-box__head">
                    <span className={`dash-share-status${share.expired ? ' is-expired' : ''}`}>
                      <Link2 size={13} /> {formatExpiry(share.expiresAt, share.expired)}
                    </span>
                    <a className="dash-share-open" href={shareUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={13} /> 新窗口打开
                    </a>
                  </div>
                  <div className="dash-share-url-row">
                    <input type="text" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
                    <button type="button" className="dash-tour-btn dash-tour-btn--primary" onClick={copyUrl}>
                      {copied ? <><Check size={14} /> 已复制</> : <><Copy size={14} /> 复制链接</>}
                    </button>
                  </div>
                </div>
              )}

              <div className="dash-share-settings">
                <div className="dash-share-field">
                  <span>链接有效期</span>
                  <div className="dash-share-pills" role="radiogroup" aria-label="链接有效期">
                    {([
                      ['7', '7 天'],
                      ['30', '30 天'],
                      ['never', '永久有效'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        className={`dash-share-pill${expiry === val ? ' is-active' : ''}`}
                        onClick={() => setExpiry(val)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="dash-share-check">
                  <input
                    type="checkbox"
                    checked={allowComments}
                    onChange={(e) => setAllowComments(e.target.checked)}
                  />
                  <span>允许访客在 3D 方案中提交批注</span>
                </label>
              </div>
            </>
          )}
        </div>

        <div className="dash-zip-foot dash-share-foot">
          {share ? (
            <>
              <div className="dash-share-foot__left">
                <button type="button" className="dash-tour-btn" disabled={busy} onClick={() => saveShare(true)}>
                  <RefreshCw size={14} /> 重置链接
                </button>
                <button type="button" className="dash-tour-btn is-danger" disabled={busy} onClick={revoke}>
                  <Trash2 size={14} /> 撤销分享
                </button>
              </div>
              <div className="dash-share-foot__right">
                <button type="button" className="dash-tour-btn" onClick={onClose}>关闭</button>
                <button type="button" className="dash-tour-btn dash-tour-btn--primary" disabled={busy} onClick={() => saveShare(false)}>
                  {busy ? '保存中…' : '保存设置'}
                </button>
              </div>
            </>
          ) : (
            <>
              <button type="button" className="dash-tour-btn" onClick={onClose}>取消</button>
              <button type="button" className="dash-tour-btn dash-tour-btn--primary" disabled={loading || busy} onClick={() => saveShare(false)}>
                <Share2 size={14} /> {busy ? '生成中…' : '生成分享链接'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
