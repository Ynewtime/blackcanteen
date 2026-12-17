import { BookOpen, ChevronDown, ExternalLink, FileSearch, MapPin, Network, Store } from 'lucide-react'
import { dotDate } from './catalog.ts'
import { RecordDetails } from './Detail.tsx'
import { placeName } from './regions.ts'
import { statuses, timingNote, whenLabel } from './downstream.ts'
import type { Supply } from './data/downstream/schema.ts'
import { edgeStatus, type TraceEdge } from './tracing.ts'
import { useApp } from './state.ts'
import { BlockButton } from './ui.tsx'

export function Observation({ item }: { item: Supply }) {
  const note = timingNote(item)
  return <div className="flow-proof">
    <p><b>{whenLabel(item)} · {item.basis}</b>{item.context && <span>{item.context}</span>}</p>
    <p>{item.product}</p>
    <p>{item.note}{note && <span className="trace-note">{note}</span>}</p>
    <CitationList item={item}/>
  </div>
}

function CitationList({item}: {item:Supply}) {
  return <ul>{item.refs.map(ref => <li key={ref.url + ref.locator}>
      <a href={ref.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        {ref.publisher}《{ref.title}》<ExternalLink size={13} />
      </a>
      <span>{ref.date && dotDate(ref.date) + ' · '}{ref.locator}</span>
    </li>)}</ul>
}

export function EdgeBadge({ edge }: { edge: TraceEdge }) {
  const status = edgeStatus(edge)
  return <span className={'supply-badge ' + status}>{status === 'failed' ? '抽检不合格' : statuses[status]}</span>
}

type Props = {
  edge: TraceEdge
  close?: () => void
  reverse?: boolean
  pivot?: () => void
  outside?: number
}

export function TraceEvidence({ edge, reverse, close, pivot, outside }: Props) {
  const { open, go } = useApp()
  const { trade, supplier, target } = edge
  const when = trade ? edge.when : dotDate(edge.disclosed)
  const primary = trade?.latest.refs[0] ?? edge.samples?.[0].sources[0]
  const preview = trade && !!pivot
  const heading = reverse ? supplier.fullName : target.full
  const timeLabel = trade ? edge.basis : '通报披露'
  function inspect() {
    close?.()
    open({ side: 'supplier', id: supplier.id, date: edge.samples?.[0]?.eventDate })
  }
  return <section className="trace-evidence" aria-label={trade ? '供货凭据' : '抽检凭据'} key={edge.key}>
    <header>
      <div className="trace-evidence-top">
        <b><FileSearch size={17}/>{trade ? '供货依据' : '样品依据'}</b>
        <EdgeBadge edge={edge} />
      </div>
      <div className="trace-subject">
        <h3>{heading}</h3>
        <p className="trace-place"><MapPin size={14}/>
          {reverse ? placeName(supplier.place,true) + ' · ' + supplier.category : [target.place, target.role].filter(Boolean).join(' · ')}
        </p>
      </div>
    </header>
    <ol className="trace-steps">
      <li><span>{trade ? '上游' : '关联上游'}</span><strong>{supplier.fullName}</strong></li>
      {edge.via && <li><span>经手方</span><strong>{trade?.latest.via || edge.via}</strong></li>}
      <li><span>{trade ? '下游' : '被抽样方'}</span><strong>{target.full}</strong></li>
    </ol>
    {preview && <dl className="trace-facts">
      <div><dt>商品</dt><dd>{edge.product}</dd></div>
      {edge.via && <div><dt>经手方</dt><dd>{trade.latest.via}</dd></div>}
      <div><dt>供货时间</dt><dd>{when}<small>{timeLabel}</small></dd></div>
    </dl>}
    {!trade && !!pivot && <p className="trace-date"><b>{when}</b><span>{timeLabel}</span></p>}
    {primary && !!pivot && <a href={primary.url} className="trace-origin" target="_blank" rel="noopener noreferrer" title={primary.title}>
      {primary.publisher.split('（')[0]}<ExternalLink size={14}/>{trade && <span>{dotDate(primary.date)} 披露</span>}
    </a>}
    {preview && <div className="trace-summary">
      <p>{trade.latest.note}</p>
      {trade.latest.timing !== 'window' && timingNote(trade.latest) && <p className="trace-note">{timingNote(trade.latest)}</p>}
      <details>
        <summary>原文与定位 · {trade.latest.refs.length}<ChevronDown size={15}/></summary>
        <div className="flow-proof">
          {trade.latest.timing === 'window' && <p>{timingNote(trade.latest)}</p>}
          {trade.latest.context && <p>{trade.latest.context}</p>}
          <CitationList item={trade.latest}/>
        </div>
      </details>
      {trade.records.length > 1 && <details>
        <summary>更早的记录 · {trade.records.length-1}<ChevronDown size={15}/></summary>
        {trade.records.slice(1).map((item,i)=><Observation item={item} key={i}/>)}
      </details>}
    </div>}
    {pivot && close && <button className="subtle trace-pivot" onClick={() => { close?.(); pivot() }}>
      <Network size={15} />{reverse ? '从这家上游往下查' : trade ? '反查该下游的供应商' : '反查该商户的上游'}
    </button>}
    {!!outside && <button className="subtle trace-widen" onClick={() => {
      close?.()
      go('downstream', { view:'graph', pivot: reverse ? 'up' : 'down', focus:edge.key })
    }}><Network size={15} />{reverse ? '查看该上游全部 ' + outside + ' 个下游' : '查看该下游全部 ' + outside + ' 家供应商'}</button>}
    {trade ? !preview && trade.records.map((item,i) => <Observation item={item} key={i} />)
      : edge.samples.map((link,i) => <RecordDetails link={link} supplier={supplier} key={i} />)}
    <div className="trace-evidence-actions">
      <button className="subtle" onClick={inspect}><BookOpen size={16} />查看上游抽检档案</button>
      {!trade && <>
        <button className="subtle" onClick={() => {
          close?.(); open({ side: 'partner', id: edge.shop.id })
        }}><Store size={16}/>查看商户档案</button>
        <button className="subtle" onClick={() => {
          close?.(); go('downstream', { view: 'graph', supplier: supplier.id })
        }}><Network size={16}/>查这家上游的供货记录</button>
        <BlockButton item={reverse ? supplier : edge.shop} />
      </>}
    </div>
  </section>
}
