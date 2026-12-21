import { prepareMemberTour } from '../utils/memberTour'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { API_BASE_URL } from '../config/api'
import type { TourDetail } from '../types/tour'
import '../components/tour/TourViewer.css'

const PlanComparison = lazy(() => import('../components/tour/PlanComparison'))

type State = { kind: 'loading' } | { kind: 'ready'; tour: TourDetail; plan?: 'A' | 'B' } | { kind: 'missing' } | { kind: 'error' }

/** /member/tours/:id — 会员全屏 3D 方案查看页。 */
function MemberTourView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const token = localStorage.getItem('token')
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    if (!token || !id || !/^\d+$/.test(id)) {
      setState({ kind: 'missing' })
      return
    }
    const controller = new AbortController()
    setState({ kind: 'loading' })
    fetch(`${API_BASE_URL}/tours/${id}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (res) => {
        if (res.status === 401) {
          localStorage.removeItem('token')
          navigate('/member', { replace: true })
          return
        }
        if (res.status === 404 || res.status === 400) { setState({ kind: 'missing' }); return }
        if (!res.ok) { setState({ kind: 'error' }); return }
        const json = await res.json()
        const prepared = await prepareMemberTour(json.data.tour as TourDetail)
        if (!controller.signal.aborted) setState({ kind: 'ready', ...prepared })
      })
      .catch(() => { if (!controller.signal.aborted) setState({ kind: 'error' }) })
    return () => controller.abort()
  }, [id, token, navigate])

  if (!token) return <Navigate to="/member" replace />

  const back = () => navigate('/member')

  if (state.kind === 'ready') {
    return (
      <Suspense fallback={<div className="tour-route-loading">3D 查看器加载中…</div>}>
        <PlanComparison key={state.tour.id}
          tour={state.tour}
          plan={state.plan}
          token={token}
          backLabel="返回会员中心"
          onBack={back}
          onAuthExpired={() => { localStorage.removeItem('token'); navigate('/member', { replace: true }) }}
        />
      </Suspense>
    )
  }

  return (
    <div className="tv-root">
      <div className="tv-overlay">
        <div className="tv-overlay__card tv-glass">
          {state.kind === 'loading' && (<><div className="tv-spinner" aria-hidden="true" /><p>正在加载方案…</p></>)}
          {state.kind === 'missing' && (<><p>方案不存在或无权访问</p><button type="button" className="tv-primary" onClick={back}>返回会员中心</button></>)}
          {state.kind === 'error' && (<><p>无法连接服务器，请稍后重试</p><button type="button" className="tv-primary" onClick={back}>返回会员中心</button></>)}
        </div>
      </div>
    </div>
  )
}

export default MemberTourView
