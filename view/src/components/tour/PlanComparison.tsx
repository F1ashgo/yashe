import { useEffect, useMemo, useState } from 'react'
import type { TourDetail } from '../../types/tour'
import { API_BASE_URL } from '../../config/api'
import { comparisonsFor } from '../../utils/memberTour'
import type { ViewSnapshot } from './engine/TourEngine'
import TourViewer, { type TourViewerProps } from './TourViewer'

export default function PlanComparison({ plan, ...props }: TourViewerProps & { plan?: 'A' | 'B' }) {
  const { tour, token, adminPreview } = props
  const [siblings, setSiblings] = useState<TourDetail[]>([])
  const [view, setView] = useState<ViewSnapshot>()
  const [activeId, setActiveId] = useState<number>(tour.id)

  useEffect(() => {
    setActiveId(tour.id)
    setView(undefined)
    const controller = new AbortController()
    const get = async (path: string) => {
      const response = await fetch(`${API_BASE_URL}/tours/${path}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
      })
      if (response.ok) return (await response.json()).data
    }
    comparisonsFor(
      tour,
      plan,
      async () => (await get('my'))?.list ?? [],
      async id => (await get(String(id)))?.tour,
      { allowDraft: Boolean(adminPreview) },
    )
      .then(list => { if (!controller.signal.aborted) setSiblings(list) })
      .catch(() => { /* The primary tour remains available independently. */ })
    return () => controller.abort()
  }, [plan, token, tour, adminPreview])

  const allPlans = useMemo(() => [tour, ...siblings], [tour, siblings])
  const current = allPlans.find(p => p.id === activeId) ?? tour

  // 2-plan project: keep the classic one-click toggle button.
  if (allPlans.length === 2) {
    const other = siblings[0]
    const swapped = current.id === other.id
    return (
      <TourViewer
        {...props}
        key={current.id}
        tour={current}
        initialView={view}
        compareLabel={swapped ? '返回原方案' : '对比方案'}
        onCompare={snapshot => { setView(snapshot); setActiveId(swapped ? tour.id : other.id) }}
      />
    )
  }

  // 3+ plans: render a multi-plan switcher preserving the camera view.
  const planOptions = allPlans.length > 2
    ? allPlans.map(p => ({ id: p.id, label: p.badge || p.title, active: p.id === current.id }))
    : undefined

  return (
    <TourViewer
      {...props}
      key={current.id}
      tour={current}
      initialView={view}
      planOptions={planOptions}
      onSelectPlan={planOptions ? (id, snapshot) => {
        if (id === current.id) return
        setView(snapshot)
        setActiveId(id)
      } : undefined}
    />
  )
}
