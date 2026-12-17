import { useState } from 'react'
import { placeName } from './regions.ts'
import { ArrowLeft, Ban, ChevronDown, ExternalLink, FileText, Link2, Network, Store } from 'lucide-react'
import {
  byMerchant, bySupplier, distinct, dotDate, edgeFields, hasTrade, incidentFor, index, matches, matchesProof, newestRecord,
  nextSteps, outlets, proofs, sourcesOf, type Edge, type Focus, type Outlet, type Proof,
} from './catalog.ts'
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
  const { open, selected } = useApp()
  if (!link.via?.length) return null
  const nodes = [supplier, ...link.via.map(id => outlets.get(id)!), link.target]
  return <details className="supply-path" open={expanded}>
    <summary><Network size={15} />查看供货路径 · {link.via.length} 个中间环节<ChevronDown size={16} /></summary>
    <ol>
      {nodes.map((item, i) => {
        const endpoint = i === 0 || i === nodes.length - 1
        const stage = i === 0 ? supplier.food : endpoint ? link.item :
          supplier.links.find(l => l.target.id === item.id && l.eventDate === link.eventDate)?.item
        return <li key={item.id}>
          <div>
            {endpoint ? <b>{item.name}</b> :
              <button className="path-node" onClick={() => open({ id: item.id, side: 'partner' })}>{item.name}</button>}
            {selected.has(item.id) && <Ban aria-label="已拉黑" size={13} />}
          </div>
          <span>{stage}</span>
        </li>
      })}
    </ol>
  </details>
}

function recordKey(l: Link) {
  return l.sampleId ?? [l.target.id, l.period, l.item, l.locator].join('/')
}

function RecordDetails({ link, supplier, upstream = false }: { link: Link; supplier: Supplier; upstream?: boolean }) {
  const { open } = useApp()
  const event = incidentFor(supplier, link)
  return <div className="record-details">
    <div className="relation-meta">
      <Status>{link.evidence}</Status>
      {hasTrade(link) && !['交易记录', '购销记录'].includes(link.evidence) && <Status>购销记录</Status>}
      {link.test && <Status>{link.test}</Status>}
      <span>{link.period}</span>
    </div>
    <p className="record-food">{link.item}{link.mark && <small>商标 · {link.mark}</small>}</p>
    <p className="relation-note">{link.note}</p>
    <SupplyPath link={link} supplier={supplier} expanded={upstream} />
    {(link.locator || link.sampleId) && <p className="record-id">
      {link.locator && <span>{link.locator}</span>}
      {link.sampleId && <span>抽样编号 {link.sampleId}</span>}
    </p>}
    <Citations refs={link.sources} />
    {event && upstream && <button className="linked-event"
      onClick={() => open({ side: 'supplier', id: supplier.id, date: event.date })}>
      <span>{link.eventDate ? '对应通报' : '供应商事件'} · {event.date.slice(0, 4)} 年 {event.date.slice(5, 7)} 月 {event.date.slice(8)} 日</span>{event.title}
    </button>}
  </div>
}

function Connection({ links, supplier }: { links: Link[]; supplier: Supplier }) {
  const { open } = useApp()
  const { target } = links[0]
  return <li className="connection-row">
    <div className="relation-head">
      <button className="relation-title" onClick={() => open({ id: target.id, side: index.has(target.id) ? 'supplier' : 'partner' })}>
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

function Connections({ item }: { item: Supplier }) {
  const [query, setQuery] = useState('')
  const [proof, choose] = useState<Proof>('')
  const records = item.links.filter(l => matchesProof(l, proof) && matches(query, ...edgeFields(l)))
  const groups = byMerchant(records.sort(newestRecord))
  return <>
    <div className="detail-subhead">
      <h4><Link2 size={18} />关联品牌与商户 <span>{groups.length} 家</span></h4>
      <small role="status">{records.length} 条记录</small>
    </div>
    <p className="helper">{item.scope ?? '以下列出所有年份的记录。请核对时间和批次，历史关联不代表收到问题批次或至今仍在采购。'}</p>
    {item.links.length >= 4 && <div className="connection-tools">
      <SearchBox query={query} update={setQuery} placeholder="查商户、地区或商品" />
      <SelectControl label="筛选关联依据" value={proof} options={proofs} onChange={choose} />
    </div>}
    <ul className="connections">
      {groups.map(links => <Connection key={links[0].target.id} links={links} supplier={item} />)}
    </ul>
    {!item.links.length ? <p className="helper">暂无具名且可以核实的下游记录。</p> :
      !groups.length && <p className="helper">没有符合条件的记录。
        <button className="subtle" onClick={() => { setQuery(''); choose('') }}>清除条件</button>
      </p>}
  </>
}

function SupplierDetail({ item, date }: { item: Supplier; date?: string }) {
  const event = item.events.find(e => e.date === date) ?? item.events[0]
  const { selected, open } = useApp()
  const incoming = outlets.get(item.id)
  return <>
    <div className="profile">
      <FoodArt art={item.art} />
      <div>
        <h3>{item.name}{selected.has(item.id) && <span className="flag"><Ban size={13} />已拉黑</span>}</h3>
        <p>{item.fullName}</p>
        <div className="profile-meta"><Area>{placeName(item.place, true)}</Area><i />{item.food}</div>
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
      <div className="incident-heading"><Status>{event.status}</Status><DateText value={event.date} /></div>
      <h4>{event.title}</h4>
      <p>{event.summary}</p>
      <Citations refs={event.sources} />
    </section>
    {incoming && <button className="upstream-link" onClick={() => open({ side: 'partner', id: item.id })}>
      <Network size={16} />查看上游供应商（{bySupplier(incoming.incoming).length}）
    </button>}
    <Connections item={item} />
    <Evidence sources={sourcesOf(item)} />
  </>
}

function Upstream({ edges }: { edges: Edge[] }) {
  const { supplier } = edges[0]
  const { open, selected } = useApp()
  const date = edges.find(e => e.eventDate)?.eventDate
  const show = () => open({ side: 'supplier', id: supplier.id, date })
  return <section className="upstream-panel">
    <div className="relation-head">
      <button className="supplier-label" onClick={show}>
        <FoodArt art={supplier.art} /><span>{supplier.name}<small>{supplier.fullName}</small></span>
      </button>
      <BlockButton item={supplier} />
    </div>
    {selected.has(supplier.id) && <p className="flag"><Ban size={14} />这家供应商在你的黑名单中</p>}
    {edges.map(edge => <RecordDetails key={recordKey(edge)} link={edge} supplier={supplier} upstream />)}
    <button className="upstream-link" onClick={show}>
      <Network size={16} />查看供应商档案与全部下游
    </button>
  </section>
}

function PartnerDetail({ item }: { item: Outlet }) {
  const { selected, open } = useApp()
  return <>
    <div className="profile">
      <OutletArt />
      <div><h3>{item.name}{selected.has(item.id) && <span className="flag"><Ban size={13} />已拉黑</span>}</h3>
        {item.fullName && item.fullName !== item.name && <p>{item.fullName}</p>}
        <div className="outlet-line">{item.place && <Area>{placeName(item.place)}</Area>}{item.kind}</div>
        {item.place?.site && <p className="site-address">{item.place.site}</p>}</div>
    </div>
    <div className="detail-subhead"><h4><Network size={18} />上游供货记录 <span>{item.incoming.length}</span></h4></div>
    {bySupplier(item.incoming).map(edges => <Upstream key={edges[0].supplier.id} edges={edges} />)}
    {nextSteps(item.id).map(next => <button className="upstream-link" key={next.id}
      onClick={() => open({ side: 'partner', id: next.id })}>
      <Link2 size={16} />下一环节 · {next.name}{selected.has(next.id) && <Ban size={14} aria-label="已拉黑" />}
    </button>)}
    {index.has(item.id) && <button className="upstream-link" onClick={() => open({ side: 'supplier', id: item.id })}>
      <Link2 size={16} />查看这家企业的下游记录
    </button>}
    <p className="helper">历史关联只描述所列时间和范围内的供货、采购或抽样情况。请对照产品、门店和批次查看。</p>
    <Evidence sources={distinct(item.incoming.flatMap(e => e.sources))} />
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
