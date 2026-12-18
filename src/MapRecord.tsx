import { noticeRole } from './data/schema.ts'
import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileSearch, MapPin, Waypoints, Link2, ArrowUpRight, ChevronsUpDown } from 'lucide-react'
import { dotDate } from './catalog.ts'
import { assessment } from './health/impact.ts'
import { sampleKey } from './health/assays.ts'
import { GradeTag, ImpactButton, Project, useMatchedItem } from './health/Health.tsx'
import { mapBadge, mapCsv } from './mapExport.ts'
import { downloadCsv } from './merchantCsv.ts'
import { intermediaries, reviewedOn } from './data/index.ts'
import { mapDirectory, type AtlasFilter, type AtlasItem, type AreaPoint } from './atlas.ts'
import { pointIcons } from './AtlasCanvas.tsx'
import { statusLabel, whenLabel } from './downstream.ts'
import { useApp } from './state.ts'
import { FoodArt, SelectControl } from './ui.tsx'

const sorting = [
  {value:'across',label:'跨区优先'},{value:'latest',label:'最新披露'},{value:'earliest',label:'最早披露'},
] as const
function ChainNode({point,role,action,extra}:{point:AreaPoint;role:string;action?:()=>void;extra?:ReactNode}) {
  const Icon=pointIcons[point.role]
  return <li className={point.role}>
    <div><Icon size={16}/></div>
    <section>
      <small>{role}<span>·</span>{point.path.join(' · ') || '地区未披露'}{point.basis==='name'?'（据名称）':''}</small>
      {action?<button onClick={action} title={point.fullName}>{point.name}<ArrowUpRight size={13}/></button>:<b title={point.fullName}>{point.name}</b>}
      {extra}
    </section>
  </li>
}

function Chain({row}:{row:AtlasItem}) {
  const {open}=useApp()
  const {link:l,supplier:s,points,orders}=row
  const handled=points.filter(p=>p.supply?.sample?.role==='handled')
  const shop=points.at(-1)!
  const received=orders.find(o=>o.sample?.role==='tested')
  const source=row.labelled ? noticeRole(s,l) : l && !orders.length ? '通报所列上游' : '供应商'
  return <ol className={'map-chain'+(orders.length && !orders[0].sale?'':' indirect')}>
    <ChainNode point={points[0]} role={source} action={()=>open({side:'supplier',id:s.id,date:l?.eventDate,sample:l&&sampleKey(l)})}/>
    {handled.map(p=><ChainNode key={p.fullName} point={p} role={p.supply?.basis==='经销'?'经销企业':'该批经手方'}/>)}
    {!handled.length && l?.via?.map(id=><li key={id} className="buyer unnamed"><div><Waypoints size={16}/></div>
      <section><b>{intermediaries[id].name}</b></section></li>)}
    {l ? <ChainNode point={shop} role={received?'下游受检单位':'受检单位'}
      action={()=>open({side:'partner',id:l.target.id,sample:sampleKey(l)})} extra={received?.closed?<em>公告载明该店已闭店</em>:null}/>
      : <ChainNode point={shop} role={orders[0].sale?'财报列名客户':'下游客户'}/>}
  </ol>
}

type StepProps = {rows:AtlasItem[]; pos:number; choose:(index:number)=>void}
function Stepper({rows,pos,choose}:StepProps) {
  return <div className="map-stepper">
    <button aria-label="上一条记录" disabled={pos===0} onClick={()=>choose(pos-1)}><ChevronLeft size={18}/></button>
    <span>{pos+1} / {rows.length}</span>
    <button aria-label="下一条记录" disabled={pos+1>=rows.length} onClick={()=>choose(pos+1)}><ChevronRight size={18}/></button>
  </div>
}

export function MapRecord({rows,pos,choose,showAll}:{showAll?:(r:AtlasItem)=>void} & StepProps) {
  const {go,open:openDetails,showHealth}=useApp()
  const row=rows[pos]
  const {supplier:s,link:l,orders,product,date,labelled}=row
  const match=useMatchedItem(l)
  const primary=l && assessment(l).primary
  const order=orders.find(o=>o.sample?.role==='tested') ?? orders[0]
  const repeatedDate=order?.when && l?.period?.startsWith(whenLabel(order)+' ') && /购进|收货/.test(l.period)
  const sources=l?.sources ?? order.refs
  const [first,...rest]=sources
  const directory=mapDirectory(row)
  const edge = l ? (labelled ? '同一抽检记录列出两方，未证实直接购销。' :
    orders.length ? '' : '仅记录同一份样品，未确认直接供货。') :
    '仅有商业往来证据，未证实客户收到过不合格样品。'
  return <aside className="map-record" data-row={row.id} aria-label="选中记录">
    <header><h2><Waypoints size={18}/>{l?'样品关联':'普通往来'}</h2>
      <div className="compact-product" aria-live="polite"><FoodArt art={l?.art??s.art}/><strong>{product}</strong></div>
      <Stepper rows={rows} pos={pos} choose={choose}/>
      {l && primary ? <button className="map-compact" title="查看健康影响与实测" aria-haspopup="dialog"
        onClick={()=>showHealth(l,match?.assay[0])}>
        <span className="compact-finding">
          <span><GradeTag grade={primary.grade}/><Project link={l}/></span>
          <small>{match && <b>{primary.name} · </b>}{primary.effect}</small>
        </span>
        <ChevronRight size={16}/>
      </button> : <p className="compact-trade">普通往来 · 未证实涉及问题批次</p>}
    </header>
    <div className="record-body" key={row.id}>
      <div className="map-product" aria-live="polite">
        <FoodArt art={l?.art??s.art}/>
        <div>
          <h3>{product}</h3>
          {l && <p><Project link={l}/></p>}
          <small>{l?.period ?? (order.basis+' · '+whenLabel(order))}{l?.mark && ' · 商标 '+l.mark}</small>
        </div>
      </div>
      {l && <ImpactButton link={l}/>}
      <Chain row={row}/>
      {edge && <p className="edge-caution"><Link2 size={15}/>{edge}</p>}
      {l?.outcome && <p className="map-outcome">{l.outcome==='立案调查'?'通报时已立案调查，未披露最终结论。':'受检方处置结果为'+l.outcome+'。'}</p>}
      {order && l && <p className="order-time">{order.when
        ? (repeatedDate?'':order.basis+' · '+whenLabel(order)+' · ')+statusLabel(order)
        : '实际供货日期未确认'}</p>}
      <div className="map-refs">
        <div><a href={first.url} target="_blank" rel="noopener noreferrer" title={first.title}>
          {first.publisher}<ExternalLink size={13}/></a><small>{date?dotDate(date)+' 披露':'披露日未明'}</small></div>
        {rest.map((ref,i)=><a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer"
          title={ref.title}>{/\.xlsx?(?:#|$)/i.test(ref.url)?'抽检表格':/\.pdf(?:#|$)/i.test(ref.url)?'抽检明细 PDF':'补充来源 '+(i+1)}
          <ExternalLink size={12}/></a>)}
        {(l?.locator||l?.sampleId||!l) && <small>{l ? [l.locator,l.sampleId&&'抽样编号 '+l.sampleId].filter(Boolean).join(' · ') : order.refs[0].locator}</small>}
        <details><summary>查看依据与说明</summary>
          <p>{l?.note ?? order.note}</p><p>{first.title}</p>
          {orders.length>1 && orders.map(o=><p key={o.full}>{o.full} · {o.basis} · {whenLabel(o)}</p>)}
        </details>
      </div>
    </div>
    <footer>
      {l && <button onClick={()=>goDetails()}><FileSearch size={15}/>抽检档案</button>}
      {directory && <button onClick={()=>go('downstream',directory)}>下游关系<ArrowUpRight size={14}/></button>}
      {showAll && <button onClick={()=>showAll(row)}><MapPin size={14}/>全国定位</button>}
    </footer>
  </aside>
  function goDetails() { openDetails({side:'supplier',id:s.id,date:l?.eventDate,sample:l&&sampleKey(l)}) }
}

const perPage=10
type ResultsProps = StepProps & {sort:AtlasFilter['sort']; sortBy:(next:AtlasFilter['sort'])=>void}
export function MapResults({rows,pos,choose,sort,sortBy}:ResultsProps) {
  const [page,setPage]=useState(Math.floor(pos/perPage))
  const start=page*perPage, total=Math.ceil(rows.length/perPage)
  return <section className="map-table" aria-label="区域记录清单">
    <header><h2>区域记录 <span>{rows.length}</span></h2>
      <div className="map-table-tools">
        <button onClick={()=>downloadCsv(mapCsv(rows),'黑食堂-地图明细-'+rows.length+'条-'+reviewedOn+'.csv')}
          aria-label="导出 CSV" title="导出全部匹配的区域记录"><Download size={15}/><span>导出 CSV</span></button>
        <SelectControl label="地图排序" icon={ChevronsUpDown} value={sort} onChange={sortBy} options={sorting}/>
      </div></header>
    <div className="map-columns map-headers" aria-hidden="true">
      <span>商品与抽检结果</span><span>供应商或生产商</span><span>受检单位或下游客户</span><span>披露日期</span><span/>
    </div>
    <ol>
      {rows.slice(start,start+perPage).map((r,i)=>{
        const last=r.points.at(-1)!
        return <li key={r.id}>
          <button className="map-columns" aria-pressed={i+start===pos} onClick={()=>choose(i+start)}>
            <span className="table-product"><FoodArt art={r.link?.art??r.supplier.art}/>
              <span><b>{r.product}</b><small>{r.link ? <><GradeTag grade={assessment(r.link).primary.grade}/><Project link={r.link}/></> : mapBadge(r)}</small></span></span>
            <span className="table-up"><b>{r.supplier.name}</b><small>{r.link && mapBadge(r)+' · '}{r.points[0].path.join(' · ')||'地区未披露'}</small></span>
            <span className="table-end"><b>{last.name}</b><small>{last.path.join(' · ')||'地区未披露'}</small></span>
            <span className="table-date">{dotDate(r.date) || '日期未披露'}</span>
            <ChevronRight size={16}/>
          </button>
        </li>
      })}
    </ol>
    {total>1 && <div className="map-pagination">
      <button aria-label="记录首页" disabled={!page} onClick={()=>setPage(0)}>首页</button>
      <button aria-label="上一页" disabled={!page} onClick={()=>setPage(page-1)}><ChevronLeft size={16}/></button>
      <label>第 <select aria-label="跳转页码" value={page} onChange={e=>setPage(Number(e.currentTarget.value))}>
        {Array.from({length:total},(_,i)=><option key={i} value={i}>{i+1}</option>)}
      </select> / {total} 页</label>
      <button aria-label="下一页" disabled={page>=total-1} onClick={()=>setPage(page+1)}><ChevronRight size={16}/></button>
      <button aria-label="记录末页" disabled={page>=total-1} onClick={()=>setPage(total-1)}>末页</button>
    </div>}
  </section>
}
