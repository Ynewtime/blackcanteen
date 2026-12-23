import { useWindow } from './useWindow.tsx'
import { isSampleLink } from './data/schema.ts'
import { ImpactButton } from './health/Health.tsx'
import { sampleContext } from './sampleContext.ts'
import { useState } from 'react'
import { CalendarDays, ChevronDown, FileText, Handshake, ListFilter, Store } from 'lucide-react'
import { timeKinds } from './downstream.ts'
import { dotDate } from './catalog.ts'
import type { timelineData, TimelineFilters, TraceEdge } from './tracing.ts'
import { EdgeBadge, TraceEvidence } from './TraceEvidence.tsx'
import { FoodArt, SelectControl } from './ui.tsx'

type Props = {
  data: ReturnType<typeof timelineData>
  value: TimelineFilters
  change: (patch: Partial<TimelineFilters>) => void
  select: (e: TraceEdge) => void
}

function DateLabel({ edge, published }: {edge: TraceEdge; published: boolean}) {
  return <div className="chron-date">
    <strong>{published || !edge.trade ? dotDate(edge.disclosed) : edge.when}</strong>
    {(published || edge.record?.timing !== 'unknown') &&
      <small>{published || !edge.trade ? '资料披露' : timeKinds[edge.record.timing]}</small>}
  </div>
}

function Event({edge, published, select}: {edge: TraceEdge; published: boolean; select: () => void}) {
  const [open, set] = useState(false)
  const context = edge.trade && sampleContext(edge.trade)
  const rawInspected = edge.samples?.[0] ?? (context && context.role!=='unlinked' ? context.sample : undefined)
  const inspected = isSampleLink(rawInspected) ? rawInspected : undefined
  const source = edge.record?.refs[0] ?? edge.samples?.[0].sources[0]
  return <li className={'chron-entry' + (open ? ' expanded' : '')}>
    <DateLabel edge={edge} published={published} />
    <div className="chron-card">
      <button className="chron-open" aria-expanded={open} onClick={() => { if (!open) select(); set(!open) }}>
        <span className="chron-path">
          <span className="chron-name"><FoodArt art={edge.art}/>{edge.supplier.name}</span>
          <span className={'chron-mid' + (edge.basis === '抽检关联' || edge.record?.sale ? ' sampled' : '')}>
            <span>{edge.via ? <><Handshake size={15}/>经 {edge.via}</> : edge.record?.sale ? '财报客户' : edge.basis}</span>
          </span>
          <span className="chron-name"><Store size={17}/>{edge.target.name}</span>
        </span>
        <EdgeBadge edge={edge}/><ChevronDown size={18}/>
      </button>
      <div className="chron-sub">
        <div>{edge.product}{context && <span className={'timeline-role role-label ' + context.role}>
            {context.shortLabel}</span>}
          {(!edge.trade || published) && <span> · {edge.when}{published && edge.via && edge.trade ? ' ' + edge.basis : ''}</span>}
        </div>
        {inspected && !open && <ImpactButton link={inspected} variant="compact"/>}
        {source && <a href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}>
          <FileText size={14}/>{source.publisher.split('（')[0]}{!published && edge.trade ? ' · ' + dotDate(edge.disclosed) + ' 披露' : ''}
        </a>}
      </div>
      {open && <TraceEvidence edge={edge}/>}
    </div>
  </li>
}

const axes = [{label:'供货时间',value:'trade'}, {label:'披露时间',value:'published'}]
const ordering = [{label:'从近到远',value:'newest'}, {label:'从远到近',value:'oldest'}]
export function TraceTimeline({ data, value, change, select }: Props) {
  const { trade, published, buckets, visible, total } = data
  const { year, axis, direction } = value
  const {limit,more}=useWindow([year,axis,direction,data.shown.length,data.shown[0]?.key].join('/'),data.shown.length,32)
  let offset=0
  const windowed=visible.flatMap(g=>{
    const space=Math.max(limit-offset,0)
    offset+=g.items.length
    return space ? [{...g,rows:g.items.slice(0,space)}] : []
  })
  const label = (id: string) => id === 'unknown' ? '日期未披露' : id + ' 年'
  const choices = [{value:'', label:'全部年份', count:total},
    ...buckets.map(g => ({value:g.id, label:label(g.id), count:g.items.length}))]
  if (year && !visible.length) choices.push({ value:year, label:label(year), count:0 })
  return <section className="chronology" aria-label={trade ? '供货时间线' : '抽检披露时间线'}>
    <aside>
      <div className="chron-overview">
        <span><CalendarDays size={17}/>{trade ? '供货时间线' : '通报时间线'}</span>
      </div>
      <div className="chron-years" role="group" aria-label="筛选年份">
        {choices.map(option => <button key={option.value} onClick={() => change({year: option.value})} aria-pressed={option.value === year}>
          {option.label}<span>{option.count}</span>
        </button>)}
      </div>
    </aside>
    <div className="chron-main">
      <div className="chron-tools">
        <SelectControl label="时间线年份" options={choices.map(c => ({value:c.value,label:c.value==='unknown' ? '日期未明' : c.label}))}
          value={year} onChange={year => change({year})}/>
        {trade && <SelectControl label="时间线日期" options={axes} value={axis}
          onChange={axis => change({axis:axis as TimelineFilters['axis'], year:''})}/>}
        <SelectControl icon={ListFilter} label="时间线排序" options={ordering} value={direction}
          onChange={direction => change({direction: direction as TimelineFilters['direction']})}/>
      </div>
      {!visible.length && <div className="chron-empty">{label(year)}没有匹配的记录。<button className="subtle" onClick={() => change({year:''})}>查看全部年份</button></div>}
      {windowed.map(({id,items,rows}) => <section key={id} className="chron-block">
        <h3>{id === 'unknown' ? '供货日期未披露' : label(id)}<span>{items.length} 条记录</span></h3>
        <ol>{rows.map(({edge,index}) => <Event key={[edge.key,edge.disclosed,edge.when,edge.product,index].join('/')} edge={edge} published={published}
          select={() => select(edge)}/>)}</ol>
      </section>)}
      {more}
    </div>
  </section>
}
