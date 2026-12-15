import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Edit2, Eye, EyeOff, Plus, RotateCcw, Search, Ticket } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'
import {
  formatPromoBenefit,
  formatPromoValidity,
  type PromoCodeItem,
  type PromoRedemptionItem,
} from '../utils/promo'
import './Dashboard.css'

type BenefitMode = 'discount' | 'amount'

interface PromoFormState {
  code: string
  label: string
  benefitMode: BenefitMode
  discount: string
  amount: string
  maxUses: string
  validFrom: string
  validUntil: string
  isPublic: number
  status: number
}

const EMPTY_FORM: PromoFormState = {
  code: '',
  label: '',
  benefitMode: 'discount',
  discount: '0.90',
  amount: '',
  maxUses: '100',
  validFrom: '',
  validUntil: '',
  isPublic: 1,
  status: 1,
}

function AdminPromos() {
  const navigate = useNavigate()
  const token = localStorage.getItem('admin_token') || ''
  const headers = { Authorization: `Bearer ${token}` }

  const [promos, setPromos] = useState<PromoCodeItem[]>([])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<PromoFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const [redemptions, setRedemptions] = useState<PromoRedemptionItem[]>([])
  const [redemptionTotal, setRedemptionTotal] = useState(0)
  const [redemptionPage, setRedemptionPage] = useState(1)
  const [filterPromoId, setFilterPromoId] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [keyword, setKeyword] = useState('')
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [logMessage, setLogMessage] = useState('')

  const invalidateSession = useCallback(() => {
    localStorage.removeItem('admin_token')
    navigate('/admin/login', { replace: true })
  }, [navigate])

  const loadPromos = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/admin/promos`, { headers })
      if (response.status === 401 || response.status === 403) return invalidateSession()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '加载优惠码失败')
      setPromos(body.data.list || [])
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : '加载优惠码失败')
    }
  }, [token, invalidateSession])

  const loadRedemptions = useCallback(async (signal?: AbortSignal) => {
    setLoadingLogs(true)
    try {
      const query = new URLSearchParams({
        page: String(redemptionPage),
        size: '20',
      })
      if (filterPromoId) query.set('promoId', filterPromoId)
      if (filterStatus) query.set('status', filterStatus)
      if (keyword.trim()) query.set('keyword', keyword.trim())

      const response = await fetch(`${API_BASE_URL}/admin/promos/redemptions?${query}`, { headers, signal })
      if (response.status === 401 || response.status === 403) return invalidateSession()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '加载核销记录失败')
      setRedemptions(body.data.list || [])
      setRedemptionTotal(body.data.total || 0)
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      setLogMessage(reason instanceof Error ? reason.message : '加载核销记录失败')
    } finally {
      if (!signal?.aborted) setLoadingLogs(false)
    }
  }, [filterPromoId, filterStatus, keyword, redemptionPage, token, invalidateSession])

  useEffect(() => { loadPromos() }, [loadPromos])
  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => loadRedemptions(controller.signal), 200)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [loadRedemptions])

  const startEdit = (item: PromoCodeItem) => {
    setEditingId(item.id)
    const isDiscount = item.discount !== null && item.discount !== undefined
    setForm({
      code: item.code,
      label: item.label || '',
      benefitMode: isDiscount ? 'discount' : 'amount',
      discount: isDiscount ? String(item.discount) : '',
      amount: !isDiscount && item.amount !== null ? String(item.amount) : '',
      maxUses: item.maxUses !== null ? String(item.maxUses) : '',
      validFrom: item.validFrom || '',
      validUntil: item.validUntil || '',
      isPublic: item.isPublic,
      status: item.status,
    })
    setMessage('')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setMessage('')
  }

  const submitForm = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const payload = {
        code: editingId ? undefined : form.code.trim().toUpperCase(),
        label: form.label.trim() || null,
        discount: form.benefitMode === 'discount' && form.discount.trim() ? Number(form.discount) : null,
        amount: form.benefitMode === 'amount' && form.amount.trim() ? Number(form.amount) : null,
        maxUses: form.maxUses.trim() ? Number(form.maxUses) : null,
        validFrom: form.validFrom || null,
        validUntil: form.validUntil || null,
        isPublic: form.isPublic,
        status: form.status,
      }
      const url = editingId ? `${API_BASE_URL}/admin/promos/${editingId}` : `${API_BASE_URL}/admin/promos`
      const method = editingId ? 'PUT' : 'POST'
      const response = await fetch(url, {
        method,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (response.status === 401 || response.status === 403) return invalidateSession()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '保存失败')
      setMessage(editingId ? '优惠码已更新' : '优惠码已创建')
      setEditingId(null)
      setForm(EMPTY_FORM)
      await loadPromos()
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (item: PromoCodeItem) => {
    const nextStatus = item.status === 1 ? 0 : 1
    const response = await fetch(`${API_BASE_URL}/admin/promos/${item.id}/status?status=${nextStatus}`, {
      method: 'PATCH',
      headers,
    })
    if (response.status === 401 || response.status === 403) return invalidateSession()
    if (response.ok) await loadPromos()
  }

  const toggleVisibility = async (item: PromoCodeItem) => {
    const nextPublic = item.isPublic === 1 ? 0 : 1
    const response = await fetch(`${API_BASE_URL}/admin/promos/${item.id}/visibility?isPublic=${nextPublic}`, {
      method: 'PATCH',
      headers,
    })
    if (response.status === 401 || response.status === 403) return invalidateSession()
    if (response.ok) await loadPromos()
  }

  const handleRevoke = async (item: PromoRedemptionItem) => {
    const reason = window.prompt(`确定撤销 ${item.userName}（${item.userEmail}）的优惠码 ${item.promoCode} 核销记录吗？\n可选填写撤销原因：`, '')
    if (reason === null) return
    setLogMessage('')
    try {
      const response = await fetch(`${API_BASE_URL}/admin/promos/redemptions/${item.id}/revoke`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      })
      if (response.status === 401 || response.status === 403) return invalidateSession()
      const body = await response.json()
      if (!response.ok) throw new Error(body.message || '撤销失败')
      setLogMessage(`已撤销 ${item.userName} 的 ${item.promoCode} 核销记录`)
      await Promise.all([loadPromos(), loadRedemptions()])
    } catch (reason) {
      setLogMessage(reason instanceof Error ? reason.message : '撤销失败')
    }
  }

  const totalPages = Math.max(1, Math.ceil(redemptionTotal / 20))

  return (
    <div className="dash-body">
      <div className="dash-body__inner">
        <section className="dash-panel">
          <div className="dash-panel__head">
            <div>
              <span className="dash-panel__eyebrow">Promo Codes</span>
              <h2><Ticket size={18} /> 优惠码管理</h2>
            </div>
            <p>配置会员中心公开优惠码与私密专属码；核销操作请在「用户管理」展开对应会员后执行。</p>
          </div>

          <form className="dash-notice-form" onSubmit={submitForm}>
            <div className="dash-promo-form__grid">
              <input
                value={form.code}
                maxLength={50}
                disabled={editingId !== null}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="优惠码（如 YASHE2026）"
                required={!editingId}
              />
              <input
                value={form.label}
                maxLength={60}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="展示标签（如 新会员专享）"
              />
              <select
                value={form.benefitMode}
                onChange={(e) => setForm({ ...form, benefitMode: e.target.value as BenefitMode })}
              >
                <option value="discount">折扣比例（0.01~0.99）</option>
                <option value="amount">固定抵扣金额（元）</option>
              </select>
              {form.benefitMode === 'discount' ? (
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="0.99"
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                  placeholder="如 0.90 表示 9 折"
                  required
                />
              ) : (
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="如 2000 表示减 ¥2000"
                  required
                />
              )}
              <input
                type="number"
                min="1"
                value={form.maxUses}
                onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
                placeholder="总核销上限（留空不限）"
              />
              <select
                value={form.isPublic}
                onChange={(e) => setForm({ ...form, isPublic: Number(e.target.value) })}
              >
                <option value={1}>公开（会员中心可见）</option>
                <option value={0}>私密（仅后台核销可见）</option>
              </select>
              <label className="dash-promo-date">
                <span>生效日期</span>
                <input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                />
              </label>
              <label className="dash-promo-date">
                <span>失效日期</span>
                <input
                  type="date"
                  value={form.validUntil}
                  onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                />
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: Number(e.target.value) })}
              >
                <option value={1}>启用</option>
                <option value={0}>停用</option>
              </select>
            </div>
            <div className="dash-notice-form__foot">
              <span role="status">{message}</span>
              <div className="dash-content-form__actions">
                {editingId !== null && (
                  <button type="button" className="dash-content-form__cancel" onClick={cancelEdit}>
                    取消编辑
                  </button>
                )}
                <button type="submit" disabled={saving}>
                  <Plus size={15} />
                  {saving ? '保存中…' : editingId !== null ? '更新优惠码' : '新建优惠码'}
                </button>
              </div>
            </div>
          </form>

          <div className="dash-notice-list">
            {promos.length === 0 ? (
              <div className="dash-notice-empty">暂无优惠码</div>
            ) : promos.map((item) => (
              <article key={item.id} className={`dash-notice-item ${item.status === 1 ? 'dash-notice-item--published' : ''}`}>
                <div className="dash-notice-item__main">
                  <div className="dash-notice-item__meta">
                    <span className="dash-promo-code">{item.code}</span>
                    <span>{formatPromoBenefit(item.discount, item.amount)}</span>
                    <span>{item.isPublic === 1 ? '公开' : '私密'}</span>
                    <span>{item.status === 1 ? '启用中' : '已停用'}</span>
                    <span>已核销 {item.usedCount}{item.maxUses !== null ? ` / ${item.maxUses}` : ' / 不限'}</span>
                  </div>
                  <h3>{item.label || '未设置展示标签'}</h3>
                  <p>有效期：{formatPromoValidity(item.validFrom, item.validUntil)}</p>
                </div>
                <div className="dash-notice-item__actions">
                  <button type="button" onClick={() => startEdit(item)}><Edit2 size={14} /> 编辑</button>
                  <button type="button" onClick={() => toggleVisibility(item)}>
                    {item.isPublic === 1 ? <><EyeOff size={14} /> 设私密</> : <><Eye size={14} /> 设公开</>}
                  </button>
                  <button type="button" onClick={() => toggleStatus(item)}>
                    {item.status === 1 ? '停用' : '启用'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="dash-panel">
          <div className="dash-panel__head">
            <div>
              <span className="dash-panel__eyebrow">Redemption Audit</span>
              <h2>核销记录（共 {redemptionTotal} 条）</h2>
            </div>
            <p>所有核销与撤销记录均永久留痕；撤销后将释放限用次数并恢复该会员再次使用资格。</p>
          </div>

          <div className="dash-promo-filters">
            <div className="dash-search dash-promo-filters__search">
              <Search size={16} />
              <input
                value={keyword}
                onChange={(e) => { setKeyword(e.target.value); setRedemptionPage(1) }}
                placeholder="按会员姓名、邮箱、手机或优惠码搜索…"
              />
            </div>
            <select
              value={filterPromoId}
              onChange={(e) => { setFilterPromoId(e.target.value); setRedemptionPage(1) }}
            >
              <option value="">全部优惠码</option>
              {promos.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => { setFilterStatus(e.target.value); setRedemptionPage(1) }}
            >
              <option value="">全部状态</option>
              <option value="USED">已核销</option>
              <option value="REVOKED">已撤销</option>
            </select>
          </div>

          {logMessage && <div className="dash-promo-log-msg" role="status">{logMessage}</div>}

          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>会员</th>
                  <th>优惠码</th>
                  <th>状态</th>
                  <th>核销时间 / 操作人</th>
                  <th>备注 / 撤销说明</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {loadingLogs ? (
                  <tr><td colSpan={6} className="dash-table__empty">加载中…</td></tr>
                ) : redemptions.length === 0 ? (
                  <tr><td colSpan={6} className="dash-table__empty">暂无核销记录</td></tr>
                ) : redemptions.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div><strong>{item.userName}</strong></div>
                      <div className="dash-promo-sub">{item.userEmail}{item.userPhone ? ` · ${item.userPhone}` : ''}</div>
                    </td>
                    <td>
                      <div className="dash-promo-code">{item.promoCode}</div>
                      <div className="dash-promo-sub">{formatPromoBenefit(item.discount, item.amount)}</div>
                    </td>
                    <td>
                      <span className={`dash-promo-badge dash-promo-badge--${item.status.toLowerCase()}`}>
                        {item.status === 'USED' ? '已核销' : '已撤销'}
                      </span>
                    </td>
                    <td>
                      <div>{item.usedAt?.replace('T', ' ').slice(0, 16)}</div>
                      {item.redeemedByName && <div className="dash-promo-sub">操作人：{item.redeemedByName}</div>}
                    </td>
                    <td>
                      <div>{item.note || '—'}</div>
                      {item.status === 'REVOKED' && (
                        <div className="dash-promo-sub">
                          撤销于 {item.revokedAt?.replace('T', ' ').slice(0, 16)}
                          {item.revokedByName ? `（${item.revokedByName}）` : ''}
                          {item.revokeReason ? `：${item.revokeReason}` : ''}
                        </div>
                      )}
                    </td>
                    <td>
                      {item.status === 'USED' && (
                        <button type="button" className="dash-promo-revoke-btn" onClick={() => handleRevoke(item)}>
                          <RotateCcw size={13} /> 撤销
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="dash-user-cards">
            {loadingLogs ? (
              <div className="dash-table__empty">加载中…</div>
            ) : redemptions.length === 0 ? (
              <div className="dash-table__empty">暂无核销记录</div>
            ) : redemptions.map((item) => (
              <article key={item.id} className="dash-user-card dash-promo-mobile-card">
                <div className="dash-promo-mobile-card__top">
                  <span className="dash-promo-code">{item.promoCode}</span>
                  <span className={`dash-promo-badge dash-promo-badge--${item.status.toLowerCase()}`}>
                    {item.status === 'USED' ? '已核销' : '已撤销'}
                  </span>
                </div>
                <p><strong>{item.userName}</strong>（{item.userEmail}）</p>
                <p className="dash-promo-sub">核销时间：{item.usedAt?.replace('T', ' ').slice(0, 16)}</p>
                {item.note && <p className="dash-promo-sub">备注：{item.note}</p>}
                {item.status === 'USED' && (
                  <button type="button" className="dash-promo-revoke-btn" onClick={() => handleRevoke(item)}>
                    <RotateCcw size={13} /> 撤销核销
                  </button>
                )}
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="dash-pagination">
              <button disabled={redemptionPage <= 1} onClick={() => setRedemptionPage(redemptionPage - 1)}>上一页</button>
              <span>{redemptionPage} / {totalPages}</span>
              <button disabled={redemptionPage >= totalPages} onClick={() => setRedemptionPage(redemptionPage + 1)}>下一页</button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default AdminPromos
