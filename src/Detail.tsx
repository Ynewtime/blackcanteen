import { ArrowLeft, Ban, ChevronDown, ExternalLink, FileText, Link2, Network, Store } from 'lucide-react'
import { distinct, index, nextSteps, outlets, sourcesOf, type Edge, type Focus, type Outlet } from './catalog.ts'
import type { Link, Source, Supplier } from './data/schema.ts'
import { useApp } from './state.ts'
import { Area, BlockButton, DateText, FoodArt, Modal, OutletArt, Sources, Status } from './ui.tsx'

function Citations({ refs }: { refs: Source[] }) {
  return <div className="inline-citations">
    {refs.map(s => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer"
      title={s.title} aria-label={s.publisher + ' · ' + s.title}>
      {s.publisher.split(' · ')[0]} <ExternalLink size={12} />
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
        const stage = i === 0 ? supplier.food : supplier.links.find(l => l.target.id === item.id)?.item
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

function Connection({ link, supplier }: { link: Link; supplier: Supplier }) {
  const { open } = useApp()
  const { target } = link
  const isSupplier = index.has(target.id)
  return <li className="connection-row">
    <div className="relation-head">
      <button className="relation-title" onClick={() => open({ id: target.id, side: isSupplier ? 'supplier' : 'partner' })}>
        <Store size={16} />{target.name}
      </button>
      <BlockButton item={target} />
    </div>
    <p className="relation-meta"><Status>{link.evidence}</Status>{link.period} · {link.item}</p>
    <p className="relation-note">{link.note}</p>
    <SupplyPath link={link} supplier={supplier} />
    <Citations refs={link.sources} />
  </li>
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
        <div className="profile-meta"><Area>{item.area}</Area><i />{item.food}</div>
      </div>
    </div>
    <section className="incident">
      {item.events.length > 1 && <div className="incident-choices" aria-label="切换事件">
        {item.events.map(e => <button key={e.date} onClick={() =>
          open({ side: 'supplier', id: item.id, date: e.date })} aria-pressed={event === e}>
          {e.date.slice(0,4)} 年记录
        </button>)}
      </div>}
      <div className="incident-heading"><Status>{event.status}</Status><DateText value={event.date} /></div>
      <h4>{event.title}</h4>
      <p>{event.summary}</p>
      <Citations refs={event.sources} />
    </section>
    {incoming && <button className="upstream-link" onClick={() => open({ side: 'partner', id: item.id })}>
      <Network size={16} />查看上游供应商（{incoming.incoming.length}）
    </button>}
    <div className="detail-subhead">
      <h4><Link2 size={18} />关联品牌与商户 <span>{item.links.length}</span></h4>
    </div>
    <p className="helper">{item.scope ?? '各条记录对应特定时间和产品。仅凭历史供货关系，不能认定商户收到问题批次或至今仍在采购。'}</p>
    <ul className="connections">
      {item.links.map(link => <Connection key={link.target.id} link={link} supplier={item} />)}
    </ul>
    {!item.links.length && <p className="helper">暂无具名且可以核实的下游记录。</p>}
    <Evidence sources={sourcesOf(item)} />
  </>
}

function Upstream({ edge }: { edge: Edge }) {
  const { supplier, evidence, item, period, note, sources } = edge
  const { open, selected } = useApp()
  const event = supplier.events.find(e => e.date === edge.eventDate) ?? supplier.events[0]
  const show = () => open({ side: 'supplier', id: supplier.id, date: event.date })
  return <section className="upstream-panel">
    <div className="relation-head">
      <button className="supplier-label" onClick={show}>
        <FoodArt art={supplier.art} /><span>{supplier.name}<small>{supplier.fullName}</small></span>
      </button>
      <BlockButton item={supplier} />
    </div>
    {selected.has(supplier.id) && <p className="flag"><Ban size={14} />这家供应商在你的黑名单中</p>}
    <p className="relation-meta"><Status>{evidence}</Status>{period}</p>
    <h4>{item}</h4>
    <p className="relation-note">{note}</p>
    <SupplyPath link={edge} supplier={supplier} expanded />
    <Citations refs={sources} />
    <div className="upstream-event">
      <span>供应商事件 · {event.date.slice(0, 4)} 年</span>
      <p>{event.title}</p>
    </div>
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
        <p>{item.kind}</p>{item.fullName && <p>{item.fullName}</p>}</div>
    </div>
    <div className="detail-subhead"><h4><Network size={18} />上游供货记录 <span>{item.incoming.length}</span></h4></div>
    {item.incoming.map(e => <Upstream key={e.supplier.id} edge={e} />)}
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
