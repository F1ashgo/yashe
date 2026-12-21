import { Fragment, useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Box, ChevronDown, ChevronUp, Plus, RefreshCw, RotateCcw, Search, Ticket, UserPlus, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'
import type { TourSummary } from '../types/tour'
import {
  formatPromoBenefit,
  getMemberPromoStatusLabel,
  type MemberPromoItem,
  type PromoRedemptionItem,
} from '../utils/promo'
import './Dashboard.css'
import './AdminTours.css'

interface Member {
  id: number
  name: string
  email: string
  phone: string | null
  promoCode: string | null
  role: string
  status: number
  createdAt: string
}

function AdminUsers() {
  const navigate = useNavigate()
  const token = localStorage.getItem('admin_token') || ''
  const headers = { Authorization: `Bearer ${token}` }
  const [stats, setStats] = useState({ total: 0, today: 0 })
  const [members, setMembers] = useState<Member[]>([])
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const invalidateSession = useCallback(() => {
    localStorage.removeItem('admin_token')
    navigate('/admin/login', { replace: true })
  }, [navigate])

  const loadStats = useCallback(async () => {
    const response = await fetch(`${API_BASE_URL}/admin/stats`, { headers })
    if (response.status === 401 || response.status === 403) return invalidateSession()
    if (response.ok) {
      const body = await response.json()
      setStats(body.data)
    }
  }, [token, invalidateSession])

  const loadMembers = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ keyword: keyword.trim(), page: String(page), size: '20' })
      const response = await fetch(`${API_BASE_URL}/admin/members?${query}`, { headers, signal })
      if (response.status === 401 || response.status === 403) return invalidateSession()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '加载用户失败')
      const data = body.data.data || body.data
      setMembers(data.list || [])
      setTotal(data.total || 0)
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      setError(reason instanceof Error ? reason.message : '加载用户失败')
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [keyword, page, token, invalidateSession])

  useEffect(() => { loadStats() }, [loadStats])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => loadMembers(controller.signal), 250)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [loadMembers])

  const totalPages = Math.max(1, Math.ceil(total / 20))
  const toggle = (id: number) => setExpanded((current) => current === id ? null : id)

  return (
    <div className="dash-body">
      <div className="dash-body__inner">
        <div className="dash-stats">
          <div className="dash-stat"><Users size={28} /><div><span className="dash-stat__num">{stats.total}</span><span className="dash-stat__label">会员总数</span></div></div>
          <div className="dash-stat"><UserPlus size={28} /><div><span className="dash-stat__num">{stats.today}</span><span className="dash-stat__label">今日新增</span></div></div>
          <button className="dash-stat dash-stat--refresh" onClick={() => { loadStats(); loadMembers() }}><RefreshCw size={28} /><div><span className="dash-stat__num">刷新</span><span className="dash-stat__label">更新用户数据</span></div></button>
        </div>

        <div className="dash-search"><Search size={18} /><input value={keyword} onChange={(e) => { setKeyword(e.target.value); setPage(1) }} placeholder="按邮箱搜索会员…" /></div>
        {error && <div className="dash-error" role="alert">{error}</div>}

        <div className="dash-table-wrap">
          <table className="dash-table">
            <thead><tr><th>ID</th><th>姓名</th><th>邮箱</th><th>手机号</th><th>注册时间</th><th></th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={6} className="dash-table__empty">加载中…</td></tr> : members.length === 0 ? <tr><td colSpan={6} className="dash-table__empty">暂无数据</td></tr> : members.map((member) => (
                <Fragment key={member.id}>
                  <tr className={`dash-table__row ${expanded === member.id ? 'dash-table__row--expanded' : ''}`}>
                    <td className="dash-table__id">{member.id}</td><td>{member.name}</td><td>{member.email}</td><td>{member.phone || '—'}</td><td>{member.createdAt?.slice(0, 10)}</td>
                    <td className="dash-table__toggle"><button aria-expanded={expanded === member.id} onClick={() => toggle(member.id)}>{expanded === member.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button></td>
                  </tr>
                  {expanded === member.id && (
                    <tr className="dash-table__detail">
                      <td colSpan={6}>
                        <MemberDetails member={member} token={token} onUnauthorized={invalidateSession} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="dash-user-cards">
          {loading ? <div className="dash-table__empty">加载中…</div> : members.map((member) => (
            <article className="dash-user-card" key={member.id}>
              <button className="dash-user-card__head" aria-expanded={expanded === member.id} onClick={() => toggle(member.id)}>
                <span><strong>{member.name}</strong><small>{member.email}</small></span>
                {expanded === member.id ? <ChevronUp /> : <ChevronDown />}
              </button>
              {expanded === member.id && (
                <MemberDetails member={member} token={token} onUnauthorized={invalidateSession} />
              )}
            </article>
          ))}
        </div>

        {totalPages > 1 && <div className="dash-pagination"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button><span>{page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button></div>}
      </div>
    </div>
  )
}

function MemberDetails({
  member,
  token,
  onUnauthorized,
}: {
  member: Member
  token: string
  onUnauthorized: () => void
}) {
  const [promos, setPromos] = useState<MemberPromoItem[]>([])
  const [history, setHistory] = useState<PromoRedemptionItem[]>([])
  const [selectedPromoId, setSelectedPromoId] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const loadPromos = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch(`${API_BASE_URL}/admin/promos/members/${member.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (response.status === 401 || response.status === 403) return onUnauthorized()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '加载优惠码状态失败')
      const nextPromos: MemberPromoItem[] = body.data.promos || []
      setPromos(nextPromos)
      setHistory(body.data.history || [])
      const firstAvailable = nextPromos.find((p) => p.memberStatus === 'AVAILABLE')
      setSelectedPromoId((current) => {
        if (current && nextPromos.some((p) => String(p.id) === current && p.memberStatus === 'AVAILABLE')) {
          return current
        }
        return firstAvailable ? String(firstAvailable.id) : ''
      })
    } catch (reason) {
      setFeedback({ type: 'err', text: reason instanceof Error ? reason.message : '加载优惠码状态失败' })
    } finally {
      setLoading(false)
    }
  }, [member.id, token, onUnauthorized])

  useEffect(() => { loadPromos() }, [loadPromos])

  const handleRedeem = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedPromoId) return
    setSubmitting(true)
    setFeedback(null)
    try {
      const response = await fetch(`${API_BASE_URL}/admin/promos/redeem`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: member.id,
          promoId: Number(selectedPromoId),
          note: note.trim() || undefined,
        }),
      })
      if (response.status === 401 || response.status === 403) return onUnauthorized()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '核销失败')
      setNote('')
      setFeedback({ type: 'ok', text: '核销成功' })
      await loadPromos()
    } catch (reason) {
      setFeedback({ type: 'err', text: reason instanceof Error ? reason.message : '核销失败' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleRevoke = async (item: PromoRedemptionItem) => {
    const reason = window.prompt(`确定撤销 ${member.name} 的优惠码 ${item.promoCode} 核销记录吗？\n可选填写撤销原因：`, '')
    if (reason === null) return
    setSubmitting(true)
    setFeedback(null)
    try {
      const response = await fetch(`${API_BASE_URL}/admin/promos/redemptions/${item.id}/revoke`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      })
      if (response.status === 401 || response.status === 403) return onUnauthorized()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '撤销失败')
      setFeedback({ type: 'ok', text: `已撤销 ${item.promoCode} 的核销记录` })
      await loadPromos()
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : '撤销失败' })
    } finally {
      setSubmitting(false)
    }
  }

  const usedCount = promos.filter((p) => p.memberStatus === 'USED').length

  return (
    <div className="dash-detail-wrap">
      <div className="dash-detail">
        <div className="dash-detail__item"><span>姓名</span><span>{member.name}</span></div>
        <div className="dash-detail__item"><span>邮箱</span><span>{member.email}</span></div>
        <div className="dash-detail__item"><span>手机</span><span>{member.phone || '未填写'}</span></div>
        <div className="dash-detail__item"><span>角色</span><span>{member.role === 'admin' ? '管理员' : '会员'}</span></div>
        <div className="dash-detail__item"><span>已核销优惠码</span><span>{loading ? '加载中…' : `${usedCount} 个`}</span></div>
        <div className="dash-detail__item"><span>注册时间</span><span>{member.createdAt?.replace('T', ' ').slice(0, 19)}</span></div>
      </div>

      <div className="dash-member-promo">
        <div className="dash-member-promo__head">
          <h4><Ticket size={15} /> 优惠码核销（每人每码限用一次）</h4>
          {feedback && (
            <span className={`dash-member-promo__msg dash-member-promo__msg--${feedback.type}`} role="status">
              {feedback.text}
            </span>
          )}
        </div>

        {loading ? (
          <div className="dash-member-promo__empty">加载优惠码状态中…</div>
        ) : (
          <>
            <form className="dash-member-promo__form" onSubmit={handleRedeem}>
              <select
                value={selectedPromoId}
                onChange={(e) => setSelectedPromoId(e.target.value)}
                aria-label="选择要核销的优惠码"
              >
                <option value="">请选择可核销的优惠码</option>
                {promos.map((promo) => {
                  const statusLabel = getMemberPromoStatusLabel(promo.memberStatus, promo.usedBySamePhone)
                  const disabled = promo.memberStatus !== 'AVAILABLE'
                  const visibilityTag = promo.isPublic === 0 ? '[私密] ' : ''
                  return (
                    <option key={promo.id} value={promo.id} disabled={disabled}>
                      {visibilityTag}{promo.code}（{formatPromoBenefit(promo.discount, promo.amount)}）- {statusLabel}
                    </option>
                  )
                })}
              </select>
              <input
                type="text"
                maxLength={255}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="核销备注（选填，如项目名称）"
              />
              <button type="submit" disabled={submitting || !selectedPromoId}>
                {submitting ? '处理中…' : '确认核销'}
              </button>
            </form>

            {history.length === 0 ? (
              <div className="dash-member-promo__empty">该会员暂无优惠码核销记录</div>
            ) : (
              <div className="dash-member-promo__history">
                {history.map((item) => (
                  <div key={item.id} className={`dash-member-promo__row ${item.status === 'REVOKED' ? 'dash-member-promo__row--revoked' : ''}`}>
                    <div className="dash-member-promo__row-main">
                      <span className="dash-promo-code">{item.promoCode}</span>
                      <span className={`dash-promo-badge dash-promo-badge--${item.status.toLowerCase()}`}>
                        {item.status === 'USED' ? '已核销' : '已撤销'}
                      </span>
                      <span className="dash-member-promo__meta">
                        {item.usedAt?.replace('T', ' ').slice(0, 16)}
                        {item.redeemedByName ? ` · 操作人：${item.redeemedByName}` : ''}
                      </span>
                      {item.note && <span className="dash-member-promo__note">备注：{item.note}</span>}
                      {item.status === 'REVOKED' && (
                        <span className="dash-member-promo__note">
                          已撤销（{item.revokedAt?.replace('T', ' ').slice(0, 16)}
                          {item.revokeReason ? `，原因：${item.revokeReason}` : ''}）
                        </span>
                      )}
                    </div>
                    {item.status === 'USED' && (
                      <button
                        type="button"
                        className="dash-promo-revoke-btn"
                        disabled={submitting}
                        onClick={() => handleRevoke(item)}
                      >
                        <RotateCcw size={13} /> 撤销
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <MemberTourShortcuts member={member} token={token} onUnauthorized={onUnauthorized} />
    </div>
  )
}

function MemberTourShortcuts({
  member,
  token,
  onUnauthorized,
}: {
  member: Member
  token: string
  onUnauthorized: () => void
}) {
  const navigate = useNavigate()
  const [tours, setTours] = useState<TourSummary[] | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${API_BASE_URL}/admin/tours?userId=${member.id}&size=50`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) return onUnauthorized()
        const body = await response.json()
        setTours(response.ok ? body.data.data.list || [] : [])
      })
      .catch(() => { if (!controller.signal.aborted) setTours([]) })
    return () => controller.abort()
  }, [member.id, token, onUnauthorized])

  const createTour = () => {
    const query = new URLSearchParams({
      create: '1',
      userId: String(member.id),
      userLabel: `${member.name}（${member.email}）`,
    })
    navigate(`/admin/tours?${query}`)
  }

  return (
    <div className="dash-member-tours">
      <div className="dash-member-promo__head">
        <h4><Box size={15} /> 3D 互动方案</h4>
        <button type="button" className="dash-tour-btn" onClick={createTour}><Plus size={14} /> 为该会员添加 3D 方案</button>
      </div>
      {tours === null ? (
        <div className="dash-member-promo__empty">加载中…</div>
      ) : tours.length === 0 ? (
        <div className="dash-member-promo__empty">该会员暂无 3D 方案</div>
      ) : (
        <div className="dash-member-tours__list">
          {tours.map((tour) => (
            <div key={tour.id} className="dash-member-tours__row">
              <div className="dash-member-tours__row-main">
                <strong>{tour.title}</strong>
                {tour.status === 1
                  ? <span className="dash-promo-badge dash-promo-badge--used">已发布</span>
                  : <span className="dash-promo-badge dash-tour-badge--draft">草稿</span>}
                <span className="dash-member-promo__meta">更新于 {tour.updatedAt?.replace('T', ' ').slice(0, 16)}</span>
              </div>
              <div className="dash-tour-actions">
                <button type="button" onClick={() => navigate(`/admin/tours?edit=${tour.id}`)}>编辑 / 预览</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default AdminUsers
