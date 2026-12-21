import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Box, ChevronRight } from 'lucide-react'
import { API_BASE_URL } from '../config/api'
import type { TourSummary } from '../types/tour'
import { fetchProtectedImageUrl } from '../utils/tourAssets'
import './MemberTours.css'

/** 会员中心「我的 3D 互动方案」区块（仅显示已发布方案）。 */
function MemberTours() {
  const [tours, setTours] = useState<TourSummary[] | null>(null)
  const token = localStorage.getItem('token') || ''

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    fetch(`${API_BASE_URL}/tours/my`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setTours(json?.data?.list ?? []))
      .catch(() => { if (!controller.signal.aborted) setTours([]) })
    return () => controller.abort()
  }, [token])

  return (
    <section className="mem-tours" aria-labelledby="mem-tours-title">
      <div className="mem-tours__head">
        <h3 id="mem-tours-title"><Box size={16} /> 我的 3D 互动方案</h3>
        <p>进入方案后可自由漫游、切换光线。有参考图时，右下角的图片会随位置和朝向自动更新。</p>
      </div>
      {tours === null ? (
        <div className="mem-tours__empty">加载中…</div>
      ) : tours.length === 0 ? (
        <div className="mem-tours__empty">设计师尚未为您上传专属 3D 互动方案</div>
      ) : (
        <div className="mem-tours__grid">
          {tours.map((t) => <TourCard key={t.id} tour={t} token={token} />)}
        </div>
      )}
    </section>
  )
}

function TourCard({ tour, token }: { tour: TourSummary; token: string }) {
  const [cover, setCover] = useState<string | null>(null)

  useEffect(() => {
    if (!tour.coverAssetKey) return
    const controller = new AbortController()
    let created: string | null = null
    fetchProtectedImageUrl(tour.id, tour.coverAssetKey, token, controller.signal)
      .then((url) => { created = url; setCover(url) })
      .catch(() => {})
    return () => {
      controller.abort()
      if (created) URL.revokeObjectURL(created)
    }
  }, [tour.id, tour.coverAssetKey, token])

  return (
    <article className="mem-tour-card">
      <Link to={`/member/tours/${tour.id}`} className="mem-tour-card__cover" aria-label={`进入 ${tour.title}`}>
        {cover ? <img src={cover} alt="" /> : <div className="mem-tour-card__placeholder"><Box size={34} /></div>}
        {tour.badge && <span className="mem-tour-card__badge">{tour.badge}</span>}
      </Link>
      <div className="mem-tour-card__body">
        <h4>{tour.title}</h4>
        {tour.subtitle && <p className="mem-tour-card__sub">{tour.subtitle}</p>}
        {((tour.openAnnotationCount ?? 0) > 0 || (tour.repliedAnnotationCount ?? 0) > 0) && (
          <p className="mem-tour-card__sub">
            {(tour.repliedAnnotationCount ?? 0) > 0 ? `设计师已回复 ${tour.repliedAnnotationCount} 条批注` : ''}
            {(tour.repliedAnnotationCount ?? 0) > 0 && (tour.openAnnotationCount ?? 0) > 0 ? ' · ' : ''}
            {(tour.openAnnotationCount ?? 0) > 0 ? `${tour.openAnnotationCount} 条待处理` : ''}
          </p>
        )}
        <div className="mem-tour-card__foot">
          <span>更新于 {tour.updatedAt?.slice(0, 10)}</span>
          <Link to={`/member/tours/${tour.id}`} className="mem-tour-card__cta">
            进入 3D 互动体验 <ChevronRight size={15} />
          </Link>
        </div>
      </div>
    </article>
  )
}

export default MemberTours
