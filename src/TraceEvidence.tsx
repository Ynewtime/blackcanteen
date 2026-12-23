import { SampleNotice, Connection } from './SampleNotice.tsx'
import { isSampleLink } from './data/schema.ts'
import { sampleKey } from './health/assays.ts'
import { sampleContext, sampleFor } from './sampleContext.ts'
import { BookOpen, ChevronDown, ExternalLink, FileSearch, MapPin, Network, Store } from 'lucide-react'
import { dotDate } from './catalog.ts'
import { RecordDetails } from './Detail.tsx'
import { placeName } from './regions.ts'
import { type DirectoryScope, supplierRows, statusLabel, timingNote, whenLabel } from './downstream.ts'
import type { Supply } from './data/downstream/schema.ts'
import { edgeStatus, type TraceEdge } from './tracing.ts'
import { useApp } from './state.ts'
import { BlockButton } from './ui.tsx'

export function Observation({ item,compact=false }: { item: Supply; compact?:boolean }) {
  const note = timingNote(item)
  return <div className="flow-proof">
    <p><b>{whenLabel(item)} · {item.basis}</b>{item.context && <span>{item.context}</span>}</p>
    {!compact && <p>{item.product}{item.sample && <span className={'observation-role role-label ' + item.sample.role}>
      {item.sample.role === 'tested' ? '受检样品对应这笔进货' : '通报列明经手这批食品'}</span>}</p>}
    <p>{!compact && item.note}{note && <span className="trace-note">{note}</span>}</p>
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
  const label = edge.record ? statusLabel(edge.record) : isSampleLink(edge.samples[0]) ? '抽检不合格' : edge.samples[0].evidence
  return <span className={'supply-badge ' + status}>{label}</span>
}

type Props = {
  edge: TraceEdge
  close?: () => void
  reverse?: boolean
  pivot?: () => void
  outside?: number
  scope?: DirectoryScope
}

export function TraceEvidence({ edge, reverse, close, pivot, outside, scope }: Props) {
  const { open, go } = useApp()
  const { trade, supplier, target, record } = edge
  const when = trade ? edge.when : dotDate(edge.disclosed)
  const primary = record?.refs[0] ?? edge.samples?.[0].sources[0]
  const preview = trade && !!pivot
  const sale = record?.sale
  const heading = reverse ? supplier.fullName : target.full
  const batch = !trade && supplierRows(supplier.id).find(r=>r.records.some(item=>{
    const l=sampleFor(item)
    return l && item.sample?.role==='tested' && edge.samples.some(other=>sampleKey(l)===sampleKey(other))
  }))
  const timeLabel = trade ? edge.basis : '通报披露'
  // The selected inspection already identifies the product and its date.
  // Retain independent dates, other transactions and intermediary roles.
  const shown=record && sampleFor(record)
  const sameTime=record?.sample?.role==='tested' && record.when && shown?.period.startsWith(when+' ') && /购进|收货/.test(shown.period)
  const facts=preview && (!sameTime || edge.via || record!==trade.latest || sale)
  function inspect() {
    close?.()
    const link=trade ? sampleContext(trade).sample : edge.samples[0]
    open({side:'supplier',id:supplier.id,date:link.eventDate,sample:sampleKey(link)})
  }
  const sampleEdge = !trade && isSampleLink(edge.samples?.[0])
  return <section className="trace-evidence" aria-label={sale ? '交易凭据' : trade ? '供货凭据' : sampleEdge ? '抽检凭据' : '往来凭据'} key={edge.key}>
    <header>
      <div className="trace-evidence-top">
        <b><FileSearch size={17}/>{sale ? '交易依据' : trade ? '供货依据' : sampleEdge ? '样品依据' : '往来依据'}</b>
        <EdgeBadge edge={edge} />
      </div>
      <div className="trace-subject">
        <h3>{heading}</h3>
        <p className="trace-place"><MapPin size={14}/>
          {reverse ? placeName(supplier.place,true) + ' · ' + supplier.category : [target.place, sale?.brand ? '关联品牌 · ' + sale.brand : target.role].filter(Boolean).join(' · ')}
        </p>
      </div>
    </header>
    {trade && <>
      {(!preview || close) && <SampleNotice row={trade} cited={preview?primary?.url:undefined}/>}
      <Connection row={trade} reverse={reverse}/>
    </>}
    <ol className={'trace-steps' + (sale ? ' reported' : '')}>
      <li><span>{sale ? '披露方' : trade ? '上游' : '关联上游'}</span><strong>{supplier.fullName}</strong></li>
      {edge.via && <li><span>经手方</span><strong>{record?.via || edge.via}</strong></li>}
      <li><span>{sale ? '财报客户' : trade ? '下游' : sampleEdge ? '被抽样方' : '关联往来方'}</span><strong>{target.full}</strong></li>
    </ol>
    {facts && <dl className="trace-facts">
      {sale ? <>
        <div><dt>销售期间</dt><dd>{when}</dd></div>
        <div><dt>销售额</dt><dd>{sale.amount} 元</dd></div>
        <div><dt>品项明细</dt><dd>未披露具体商品和门店</dd></div>
      </> : !shown && <div><dt>商品</dt><dd>{edge.product}</dd></div>}
      {edge.via && <div><dt>经手方</dt><dd>{record.via}</dd></div>}
      {!sale && !sameTime && <div><dt>{record.sample ? '对应时间' : '供货时间'}</dt><dd>{when}<small>{timeLabel}</small></dd></div>}
      {record !== trade.latest && <div><dt>最近往来</dt><dd>{whenLabel(trade.latest)} · {trade.latest.product}
        <small>与上述抽检分开记录</small></dd></div>}
    </dl>}
    {!trade && !!pivot && <p className="trace-date"><b>{when}</b><span>{timeLabel}</span></p>}
    {preview && primary && <a href={primary.url} className="trace-origin" target="_blank" rel="noopener noreferrer" title={primary.title}>
      {primary.publisher.split('（')[0]}<ExternalLink size={14}/>{trade && <span>{dotDate(primary.date)} 披露</span>}
    </a>}
    {preview && <div className="trace-summary">
      {!sale && (!record.sample?.rowId || trade.records.length>1 || record.sample.role!=='tested') && <p>{record.note}</p>}
      {record.timing !== 'window' && timingNote(record) && <p className="trace-note">{timingNote(record)}</p>}
      <details>
        <summary>原文与定位 · {record.refs.length}<ChevronDown size={15}/></summary>
        <div className="flow-proof">
          {sale && <p>{record.note}</p>}
          {record.timing === 'window' && <p>{timingNote(record)}</p>}
          {record.context && <p>{record.context}</p>}
          <CitationList item={record}/>
        </div>
      </details>
      {trade.records.length > 1 && <details>
        <summary>其他往来 · {trade.records.length-1}<ChevronDown size={15}/></summary>
        {trade.records.filter(item => item !== record).map((item,i)=><Observation item={item} key={i}/>)}
      </details>}
    </div>}
    {pivot && close && <button className="subtle trace-pivot" onClick={() => { close?.(); pivot() }}>
      <Network size={15} />{reverse ? '从这家上游往下查' : trade ? '反查该下游的供应商' : '反查该商户的上游'}
    </button>}
    {!!outside && <button className="subtle trace-widen" onClick={() => {
      close?.()
      go('downstream', { view:'graph', scope, pivot: reverse ? 'up' : 'down', focus:edge.key })
    }}><Network size={15} />{reverse ? '查看该上游全部 ' + outside + ' 个下游' : '查看该下游全部 ' + outside + ' 家供应商'}</button>}
    {trade ? !preview && trade.records.map((item,i) => <Observation item={item} compact={trade.records.length===1 && item.sample?.role==='tested' && !!item.sample.rowId} key={i} />)
      : edge.samples.map((link,i) => <RecordDetails link={link} supplier={supplier} key={i} />)}
    <div className="trace-evidence-actions">
      <button className="subtle" onClick={inspect}><BookOpen size={16} />查看上游抽检档案</button>
      {!trade && <>
        <button className="subtle" onClick={() => {
          close?.(); open({ side: 'partner', id: edge.shop.id,sample:sampleKey(edge.samples[0]) })
        }}><Store size={16}/>查看商户档案</button>
        {batch && <button className="subtle" onClick={() => {
          close?.(); go('downstream', { view:'graph', supplier:supplier.id, focus:batch.key,
            incident:supplier.events.length>1 ? edge.samples[0].eventDate : '' })
        }}><Network size={16}/>查看这批商品的供货路径</button>}
        <BlockButton item={reverse ? supplier : edge.shop} />
      </>}
    </div>
  </section>
}
