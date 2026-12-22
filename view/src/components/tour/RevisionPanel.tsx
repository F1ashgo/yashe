import { useEffect, useState } from 'react'
import type { TourDetail } from '../../types/tour'
import type { ZipImportReport } from './ZipImportModal'

type Request = <T>(path: string, init?: RequestInit) => Promise<{ok: boolean; message: string; data: T}>
type Props = {
  tour: TourDetail
  request: Request
  disabled: boolean
  apply: (t: TourDetail) => void
  updated?: TourDetail
  preview: (t: TourDetail) => void
}

export default function RevisionPanel({tour, request, disabled, apply, preview, updated}: Props) {
  const [file,setFile] = useState<File>()
  const [report,setReport] = useState<ZipImportReport>()
  const [options,setOptions] = useState<TourDetail[]>([])
  const [mapping,setMapping] = useState<Record<string,number>>({})
  const [batch,setBatch] = useState<TourDetail[]>([])
  useEffect(() => {
    if (updated) setBatch(items => items.map(item => item.id === updated.id ? updated : item))
  }, [updated])
  const [summary,setSummary] = useState('')
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const selected = batch.length ? batch.map(t => t.id === tour.id ? tour : t) : [tour]
  const ready = report?.valid && report.plans.every(p => mapping[p.key]) &&
    new Set(Object.values(mapping)).size === report.plans.length && Object.values(mapping).includes(tour.id)
  const expected = (t: TourDetail) => ({ id:t.id, base:t.revision, draftKey:t.draftKey, summary:summary.trim() })
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMessage('')
    try { await fn() } catch (e) { setMessage(e instanceof Error ? e.message : '操作失败') }
    finally { setBusy(false) }
  }
  const get = async (id:number) => {
    const r = await request<{tour:TourDetail}>('/admin/tours/'+id)
    if (!r.ok) throw Error(r.message)
    return r.data.tour
  }
  const upload = async (dry:boolean) => {
    if (!file) return
    if (!dry && !window.confirm('用 ZIP 替换所选方案的工作草稿及草稿定位？已发布的历史版本和批注将保留。')) return
    const fd = new FormData()
    fd.append('file',file)
    fd.append('userId',String(tour.userId))
    fd.append('dryRun',String(dry))
    fd.append('mapping',JSON.stringify(dry ? {} : Object.fromEntries(
      report!.plans.map(p => [p.key,expected(options.find(t => t.id === mapping[p.key])!)]))))
    const r = await request<{report:ZipImportReport}>('/admin/tours/revisions/stage',{method:'POST',body:fd})
    if (!r.ok) throw Error(r.message)
    const result = r.data.report
    setReport(result)
    if (!result.valid) throw Error([...result.errors,...result.plans.flatMap(p=>p.errors)].join('；'))
    if (dry) {
      const cfg = tour.sceneConfig
      const ids = [...new Set([...(cfg.comparisonTourIds ?? []),cfg.comparisonTourId])]
        .filter((id): id is number => !!id && id !== tour.id)
      const others = await Promise.all(ids.map(get))
      setOptions([tour,...others.filter(t => t.userId === tour.userId && t.revision)])
      setMapping({})
    } else {
      apply(result.createdTours.find(t => t.id === tour.id)!)
      setBatch(result.createdTours)
      setReport(undefined)
      setMessage('草稿已载入。请逐一预览，核对批注位置后发布。')
    }
  }
  const publish = async () => {
    if (!window.confirm('确认发布以下修订？原链接将显示最新版本。\n'+selected.map(t => t.title+' → V'+(t.revision!+1)).join('\n'))) return
    const r = await request('/admin/tours/revisions/publish',{method:'POST',body:JSON.stringify(selected.map(expected))})
    if (!r.ok) throw Error(r.message)
    setBatch([]); setSummary(''); setReport(undefined)
    apply(await get(tour.id))
    setMessage('修订已发布，原分享链接继续有效。')
  }
  return <section className="dash-panel revision-panel">
    <h3>版本管理 · 当前 V{tour.revision}</h3>
    <p>保存只会更新工作草稿。发布修订后，客户可在原链接切换版本。位置待核对的批注会保留在列表中。</p>
    {disabled && <p>请先保存当前修改。</p>}
    <fieldset disabled={disabled || busy}>
      <div>
        <input type="file" aria-label="修订 ZIP" accept=".zip" onChange={e=>{setFile(e.target.files?.[0]);setReport(undefined)}} />
        <button className="dash-tour-btn" disabled={!file} onClick={()=>run(()=>upload(true))}>检查修订 ZIP</button>
      </div>
      {report?.valid && <>
        {report.plans.map(p=><label key={p.key}>{p.title} · {p.imageCount} 图 / {p.modelCount} 模型
          <select value={mapping[p.key] || ''} onChange={e=>setMapping({...mapping,[p.key]:Number(e.target.value)})}>
            <option value="">选择原方案</option>
            {options.map(t=><option value={t.id} key={t.id}>#{t.id} {t.title} · V{t.revision}</option>)}
          </select>{p.warnings.join('；')}
        </label>)}
        <button className="dash-tour-btn" disabled={!ready} onClick={()=>run(()=>upload(false))}>载入所选草稿</button>
      </>}
      <div>{selected.map(t=><button key={t.id} className="dash-tour-btn" onClick={()=>preview(t)}>预览草稿 · {t.title}</button>)}</div>
      <div>
        <input aria-label="修订说明" placeholder="修订说明，例如调整入户门位置" maxLength={240} value={summary} onChange={e=>setSummary(e.target.value)} />
        <button className="dash-tour-btn dash-tour-btn--primary" disabled={!summary.trim() || !!report} onClick={()=>run(publish)}>发布修订 ({selected.length})</button>
        <button className="dash-tour-btn" onClick={()=>run(async()=>{apply(await get(tour.id));setBatch([]);setReport(undefined);setMessage('已刷新当前方案，请重新核对批注。')})}>刷新当前方案</button>
      </div>
      <details><summary>版本历史与恢复</summary>
        {tour.versions?.map(v=><div key={v.number}>V{v.number} · {v.publishedAt.slice(0,10)} · {v.summary}
          <button className="dash-tour-btn" onClick={()=>run(async()=>{
            if (!window.confirm('用 V'+v.number+' 覆盖当前工作草稿和草稿定位？')) return
            const r=await request<{tour:TourDetail}>(`/admin/tours/${tour.id}/versions/${v.number}/restore`,
              {method:'POST',body:JSON.stringify(expected(tour))})
            if (!r.ok) throw Error(r.message)
            apply(r.data.tour); setBatch([]); setReport(undefined); setSummary('恢复 V'+v.number)
          })}>恢复至草稿</button>
        </div>)}
      </details>
    </fieldset>
    <p role="status">{busy ? '处理中…' : message}</p>
  </section>
}
