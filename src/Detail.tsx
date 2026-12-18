import { noticeRole } from './data/schema.ts'
import { HealthSearch, ImpactButton, Project } from './health/Health.tsx'
import { sampleKey } from './health/assays.ts'
import { mapHash, mapRowId } from './atlas.ts'
import { useState } from 'react'
import { defaultScope, parseDirectory, scopeLabels, supplierRows } from './downstream.ts'
import { placeName } from './regions.ts'
import { ArrowLeft, Ban, ChevronDown, ExternalLink, FileText, Link2, MapPinned, Network, Store } from 'lucide-react'
import {
  byMerchant, bySupplier, distinct, dotDate, edgeFields, hasTrade, incidentFor, incidentStatus, index, matches, matchesProof, newestRecord,
  outlets, proofs, sourcesOf, type Edge, type Focus, type Outlet, type Proof,
} from './catalog.ts'
import { intermediaries } from './data/index.ts'
import type { Link, Source, Supplier } from './data/schema.ts'
import { useApp } from './state.ts'
import { Area, BlockButton, DateText, FoodArt, Modal, OutletArt, SearchBox, SelectControl, Sources, Status } from './ui.tsx'

function sourceLabel(s: Source) {
  if (/\.xlsx?(?:[?#]|$)/i.test(s.url)) return '抽检明细 Excel'
  const publisher = s.publisher.split(' · ')[0]
  return publisher + (/\.pdf(?:[?#]|$)/i.test(s.url) ? ' · PDF' : '')
}

function Citations({ refs }: { refs: Source[] }) {
  return <div className="inline-citations">
    {refs.map(s => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"
      title={s.title} aria-label={sourceLabel(s) + ' · ' + s.title}>
      {sourceLabel(s)} <ExternalLink size={12} />
    </a>)}
  </div>
}

function Evidence({ sources }: { sources: Source[] }) {
  return <details className="source-box">
    <summary><FileText size={17} />全部资料来源（{sources.length}）<ChevronDown size={18} /></summary>
    <Sources items={sources} />
  </details>
}

function SupplyPath({ link, supplier, expanded = false }: { link: Link; supplier: Supplier; expanded?: boolean }) {
  if (!link.via?.length) return null
  return <details className="supply-path" open={expanded}>
    <summary><Network size={15} />查看供货路径 · {link.via.length} 个中间环节<ChevronDown size={16} /></summary>
    <ol>
      <li><div><b>{supplier.name}</b></div><span>上游供货方</span></li>
      {link.via.map(id => <li key={id}>
        <div><b>{intermediaries[id].name}</b></div><span>中间环节，非被抽样单位</span>
      </li>)}
      <li><div><b>{link.target.name}</b></div><span>被抽样单位 · {link.item}</span></li>
    </ol>
  </details>
}

function prioritize<T extends Link>(list:T[],key?:string) {
  const match=key && list.find(l=>sampleKey(l)===key)
  return match?[match,...list.filter(l=>l!==match)]:list
}

function recordKey(l: Link) {
  return l.rowId ?? l.sampleId ?? [l.target.id, l.period, l.item, l.locator].join('/')
}

export function RecordDetails({ link, supplier, upstream = false }: { link: Link; supplier: Supplier; upstream?: boolean }) {
  const { showMap } = useApp()
  const event = incidentFor(supplier,link)
  // The national release already repeats the conclusion as the first sentence.
  // Preserve other evidence (including non-penalty decisions) in full.
  const text = link.origin ? link.note.slice(link.note.indexOf('。')+1) : link.note
  return <div className="record-details">
    <div className="relation-meta">
      {upstream && <Status>抽检不合格</Status>}
      {link.origin==='supply' ? <Status>列明供货方</Status> : hasTrade(link) && <Status>购销记录</Status>}
      {upstream && noticeRole(supplier,link) && <Status>{noticeRole(supplier,link)}</Status>}
      {link.via?.length ? <Status>间接供货</Status> : null}
      <span>{link.period}</span>
    </div>
    <p className="record-food">{link.item} <span className="project-name"><Project link={link}/></span>{link.mark && <small>商标 · {link.mark}</small>}</p>
    <ImpactButton link={link}/>
    <p className="relation-note">{link.origin==='label'?'通报仅列明标称生产商，未确认直接购销。':text}</p>
    <SupplyPath link={link} supplier={supplier} expanded={upstream} />
    {(link.locator || link.sampleId) && <p className="record-id">
      {link.locator && <span>{link.locator}</span>}
      {link.sampleId && <span>抽样编号 {link.sampleId}</span>}
    </p>}
    <Citations refs={link.sources} />
    <button className="linked-event view-on-map" onClick={()=>{
      showMap(mapHash({row:mapRowId(supplier,link)}),true)
      window.scrollTo({top:0,behavior:'instant'})
    }}><MapPinned size={15}/>在地图查看这份样品</button>
    {event && upstream && <time className="record-published" dateTime={event.date}>
      通报于 {event.date.replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$1 年 $2 月 $3 日')}
    </time>}
  </div>
}

function Connection({ links, supplier }: { links: Link[]; supplier: Supplier }) {
  const { open } = useApp()
  const { target } = links[0]
  return <li className="connection-row">
    <div className="relation-head">
      <button className="relation-title" onClick={() => open({ id:target.id,side:'partner',sample:sampleKey(links[0]) })}>
        <Store size={16} />{target.name}
      </button>
      <BlockButton item={target} />
    </div>
    <div className="outlet-line">
      {target.place && <Area>{placeName(target.place, true)}</Area>}{target.kind}
      {links.length > 1 && <span>共 {links.length} 条</span>}
    </div>
    {target.place?.site && <p className="site-address">{target.place.site}</p>}
    {links.map(link => <RecordDetails key={recordKey(link)} link={link} supplier={supplier} />)}
  </li>
}

function Connections({ item, date }: { item: Supplier; date:string }) {
  const [allDates, setAllDates] = useState(false)
  const multiple = item.events.length > 1
  const links = allDates ? item.links : item.links.filter(l=>l.eventDate === date)
  const [query, setQuery] = useState('')
  const [proof, choose] = useState<Proof>('')
  const records = links.filter(l => matchesProof(l, proof) && matches(query, ...edgeFields(l)))
  const {focus}=useApp()
  const groups = byMerchant(prioritize(records.sort(newestRecord),focus?.sample))
  return <>
    <div className="detail-subhead">
      <h4><Link2 size={18} />被抽样商户 <span>{groups.length} 家</span></h4>
      <small role="status">{records.length} 条记录</small>
    </div>
    {multiple && <div className="connection-period" role="group" aria-label="商户记录范围">
      <button aria-pressed={!allDates} onClick={()=>{setAllDates(false); setQuery(''); choose('')}}>本次通报</button>
      <button aria-pressed={allDates} onClick={()=>setAllDates(true)}>全部通报（{item.events.length}）</button>
    </div>}
    {item.scope && <p className="helper">{item.scope}</p>}
    {links.length >= 4 && <div className="connection-tools">
      <SearchBox query={query} update={setQuery} placeholder="查商户、地区或商品" />
      <SelectControl label="筛选关联依据" value={proof} options={proofs} onChange={choose} />
    </div>}
    <HealthSearch value={query}><ul className="connections">
      {groups.map(links => <Connection key={links[0].target.id} links={links} supplier={item} />)}
    </ul></HealthSearch>
    {!links.length ? <p className="helper">暂无可展示的不合格样品。</p> :
      !groups.length && <p className="helper">没有符合条件的记录。
        <button className="subtle" onClick={() => { setQuery(''); choose('') }}>清除条件</button>
      </p>}
  </>
}

function SupplierDetail({ item, date }: { item: Supplier; date?: string }) {
  const event = item.events.find(e => e.date === date) ?? item.events[0]
  const { selected, open, go, directory, focus } = useApp()
  const scope = parseDirectory(directory ?? '')?.scope ?? defaultScope
  const buyers = supplierRows(item.id,scope)
  const hiddenOnly = !buyers.length && scope===defaultScope && supplierRows(item.id,'unlinked').length > 0
  const focusedRows = buyers.filter(r=>r.records.some(s=>s.sample?.date===event.date))
  const byNotice = item.events.length>1 && focusedRows.length>0 && scope!=='all'
  const buyerHint = hiddenOnly ? '仅有未证实关联的往来，筛选查看' : byNotice ?
    '本次通报 · ' + focusedRows.length + ' 条关系' :
    buyers.length ? ((item.events.length>1 && !focusedRows.length) ? '其他通报 · ' : scopeLabels[scope] + ' · ') + buyers.length + ' 条' : '查看核查说明'
  const eventLinks=prioritize(item.links.filter(l=>l.eventDate===event.date),focus?.sample)
  const legacy=!eventLinks[0]?.origin
  const heading=eventLinks[0]
  const supplierLabel=noticeRole(item,eventLinks.every(l=>l.origin==='label')?heading:undefined) || '上游主体'
  const incoming = outlets.get(item.id)
  return <>
    <div className="profile">
      <FoodArt art={eventLinks[0]?.art ?? item.art} />
      <div>
        <h3>{item.name}{selected.has(item.id) && <span className="flag"><Ban size={13} />已拉黑</span>}</h3>
        {item.fullName!==item.name && <p>{item.fullName}</p>}
        <div className="profile-meta"><Area>{placeName(item.place, true)||'地区未披露'}</Area><i />{supplierLabel}</div>
      </div>
    </div>
    <section className="incident">
      {item.events.length > 1 && <div className="incident-choices" aria-label="切换事件">
        {item.events.map(e => <button key={e.date} onClick={() =>
          open({ side: 'supplier', id: item.id, date: e.date })} aria-pressed={event === e}>
          {item.events.some(v => v !== e && v.date.slice(0, 4) === e.date.slice(0, 4)) ?
            dotDate(e.date) : e.date.slice(0, 4) + ' 年记录'}
        </button>)}
      </div>}
      <div className="incident-heading">
        <Status>抽检不合格</Status><span className="published-date"><DateText value={event.date} /> 披露</span>
        {event.status !== '抽检不合格' && <Status>{incidentStatus(item, event)}</Status>}
      </div>
      {legacy && <h4>{event.title}</h4>}
      {legacy && <details className="notice-context"><summary>通报背景</summary><p>{event.summary}</p></details>}
      {heading && eventLinks.length>1 && <p className="notice-first">共 {eventLinks.length} 份样品，先列出{focus?.sample?'所选':'第一份'}样品 · {heading.item}</p>}
    </section>
    {incoming && <button className="upstream-link" onClick={() => open({ side: 'partner', id: item.id })}>
      <Network size={16} />查看上游供应商（{bySupplier(incoming.incoming).length}）
    </button>}
    <Connections key={item.id+'/'+event.date} item={item} date={event.date} />
    <button className="directory-link" onClick={() => go('downstream', { supplier:item.id, scope:hiddenOnly?'unlinked':scope, incident:byNotice ? event.date : '' })}>
      <Network size={18} /><span>{!buyers.length && !hiddenOnly ? '查看下游核查说明' : <>查看下游名单 <small>{buyerHint}</small></>}</span>
      <ChevronDown size={17} />
    </button>
    {(item.links.length>1 || legacy) && <Evidence sources={sourcesOf(item)} />}
  </>
}

function Upstream({ edges }: { edges: Edge[] }) {
  const { supplier } = edges[0]
  const { open, selected } = useApp()
  const date = edges.find(e => e.eventDate)?.eventDate
  const show = () => open({ side:'supplier',id:supplier.id,date,sample:sampleKey(edges[0]) })
  return <section className="upstream-panel">
    <div className="relation-head">
      <button className="supplier-label" onClick={show}>
        <FoodArt art={edges[0]?.art ?? supplier.art} /><span>{supplier.name}{supplier.name!==supplier.fullName&&<small>{supplier.fullName}</small>}</span>
      </button>
      <BlockButton item={supplier} />
    </div>
    {selected.has(supplier.id) && <p className="flag"><Ban size={14} />这家供应商在你的黑名单中</p>}
    {edges.map(edge => <RecordDetails key={recordKey(edge)} link={edge} supplier={supplier} upstream />)}
    <button className="upstream-link" onClick={show}><Network size={16}/>查看供应商档案</button>
  </section>
}

function PartnerDetail({ item }: { item: Outlet }) {
  const { selected, open, focus } = useApp()
  return <>
    <div className="profile">
      <OutletArt />
      <div><h3>{item.name}{selected.has(item.id) && <span className="flag"><Ban size={13} />已拉黑</span>}</h3>
        {item.fullName && item.fullName !== item.name && <p>{item.fullName}</p>}
        <div className="outlet-line">{item.place && <Area>{placeName(item.place)}</Area>}{item.kind}</div>
        {item.place?.site && <p className="site-address">{item.place.site}</p>}</div>
    </div>
    <div className="detail-subhead"><h4><Network size={18} />不合格样品与上游 <span>{item.incoming.length}</span></h4></div>
    {bySupplier(prioritize([...item.incoming].sort(newestRecord),focus?.sample)).map(edges => <Upstream key={edges[0].supplier.id} edges={edges} />)}
    {index.has(item.id) && <button className="upstream-link" onClick={() => open({ side: 'supplier', id: item.id })}>
      <Link2 size={16} />查看这家企业关联的不合格样品
    </button>}
    <p className="helper">结论只适用于所列样品。被抽样单位、标称生产商或供货方的责任以监管部门的认定为准。</p>
    {item.incoming.length>1 && <Evidence sources={distinct(item.incoming.flatMap(e => e.sources))} />}
  </>
}

export function Detail({ focus }: { focus: Focus }) {
  const { close, depth, setOverlay } = useApp()
  const supplier = focus.side === 'supplier' ? index.get(focus.id) : undefined
  const partner = outlets.get(focus.id)
  const item = supplier ?? partner
  if (!item) return null
  return <Modal drawer title={supplier ? '供应商溯源' : '品牌与商户溯源'} close={() => close()}
    before={depth > 1 && <button className="icon-button" onClick={() => close(true)} aria-label="返回上一层">
      <ArrowLeft size={19} /></button>}
    footer={<>
      <BlockButton item={item} wide />
      {supplier && !!supplier.links.length &&
        <button className="primary" onClick={() => setOverlay({ type: 'batch', supplier })}>
          <Network size={17} />批量拉黑
        </button>}
    </>}>
    {supplier ? <SupplierDetail item={supplier} date={focus.date} /> :
      partner && <PartnerDetail item={partner} />}
  </Modal>
}
