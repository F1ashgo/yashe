import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'
import type { TourDetail } from '../types/tour'
import type { ViewSnapshot } from '../components/tour/engine/TourEngine'
import { prepareMemberTour } from '../utils/memberTour'
import '../components/tour/TourViewer.css'

const TourViewer = lazy(() => import('../components/tour/TourViewer'))

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; primary: TourDetail; siblings: TourDetail[]; allowComments: boolean }
  | { kind: 'invalid' }
  | { kind: 'error' }

/** /share/tour/:token — 公开免登录 3D 方案分享页（含关联多方案对比与访客批注）。 */
function SharedTourView() {
  const { token } = useParams()
  const navigate = useNavigate()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [activeId, setActiveId] = useState<number | null>(null)
  const [view, setView] = useState<ViewSnapshot>()

  useEffect(() => {
    if (!token || !token.trim()) {
      setState({ kind: 'invalid' })
      return
    }
    const controller = new AbortController()
    setState({ kind: 'loading' })
    setActiveId(null)
    setView(undefined)

    fetch(`${API_BASE_URL}/share/tours/${encodeURIComponent(token.trim())}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 404 || res.status === 400) {
          if (!controller.signal.aborted) setState({ kind: 'invalid' })
          return
        }
        if (!res.ok) {
          if (!controller.signal.aborted) setState({ kind: 'error' })
          return
        }
        const json = await res.json()
        const rawPrimary = json.data?.tour as TourDetail | undefined
        if (!rawPrimary) {
          if (!controller.signal.aborted) setState({ kind: 'invalid' })
          return
        }
        const rawSiblings = Array.isArray(json.data?.siblings)
          ? (json.data.siblings as TourDetail[])
          : []
        const allowComments = json.data?.allowComments !== false

        const [preparedPrimary, ...preparedSiblings] = await Promise.all([
          prepareMemberTour(rawPrimary).then((r) => r.tour),
          ...rawSiblings.map((s) => prepareMemberTour(s).then((r) => r.tour)),
        ])

        if (!controller.signal.aborted) {
          setActiveId(preparedPrimary.id)
          setState({
            kind: 'ready',
            primary: preparedPrimary,
            siblings: preparedSiblings,
            allowComments,
          })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'error' })
      })

    return () => controller.abort()
  }, [token])

  const allPlans = useMemo(
    () => (state.kind === 'ready' ? [state.primary, ...state.siblings] : []),
    [state],
  )

  const back = () => navigate('/')

  if (state.kind === 'ready' && token) {
    const current = allPlans.find((p) => p.id === activeId) ?? state.primary
    const isTwoPlans = allPlans.length === 2
    const other = isTwoPlans ? state.siblings[0] : null
    const swapped = other ? current.id === other.id : false
    const planOptions = allPlans.length > 2
      ? allPlans.map((p) => ({ id: p.id, label: p.badge || p.title, active: p.id === current.id }))
      : undefined

    return (
      <Suspense fallback={<div className="tour-route-loading">3D 查看器加载中…</div>}>
        <TourViewer
          key={current.id}
          tour={current}
          token=""
          shareToken={token}
          allowComments={state.allowComments}
          backLabel="雅舍首页"
          onBack={back}
          initialView={view}
          compareLabel={isTwoPlans ? (swapped ? '返回原方案' : '对比方案') : undefined}
          onCompare={isTwoPlans && other ? (snapshot) => {
            setView(snapshot)
            setActiveId(swapped ? state.primary.id : other.id)
          } : undefined}
          planOptions={planOptions}
          onSelectPlan={planOptions ? (id, snapshot) => {
            if (id === current.id) return
            setView(snapshot)
            setActiveId(id)
          } : undefined}
        />
      </Suspense>
    )
  }

  return (
    <div className="tv-root">
      <div className="tv-overlay">
        <div className="tv-overlay__card tv-glass">
          {state.kind === 'loading' && (
            <>
              <div className="tv-spinner" aria-hidden="true" />
              <p>正在加载 3D 分享方案…</p>
            </>
          )}
          {state.kind === 'invalid' && (
            <>
              <p>该分享链接无效或已过期，请联系设计师重新获取。</p>
              <button type="button" className="tv-primary" onClick={back}>前往雅舍首页</button>
            </>
          )}
          {state.kind === 'error' && (
            <>
              <p>无法连接服务器，请稍后重试。</p>
              <button type="button" className="tv-primary" onClick={back}>前往雅舍首页</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default SharedTourView
