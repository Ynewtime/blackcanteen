import { isSampleLink, noticeRole } from './data/schema.ts'
import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileSearch, MapPin, Waypoints, Link2, ArrowUpRight, ChevronsUpDown } from 'lucide-react'
import { dotDate } from './catalog.ts'
import { assessment } from './health/impact.ts'
import { sampleKey } from './health/assays.ts'
import { GradeTag, ImpactButton, Project, useMatchedItem } from './health/Health.tsx'
import { mapBadge, mapCsv, mapEndpoints } from './mapExport.ts'
import { downloadCsv } from './merchantCsv.ts'
import { catalogDate, intermediaries } from './data/index.ts'
import { mapDirectory, type AtlasFilter, type AtlasItem, type AreaPoint } from './atlas.ts'
import { pointIcons } from './AtlasCanvas.tsx'
import { statusLabel, supplierRows, whenLabel } from './downstream.ts'
import { useApp } from './state.ts'
import { FoodArt, ReviewTag, SelectControl, Status } from './ui.tsx'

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
  const tested = isSampleLink(l)
  const handled=points.filter(p=>p.supply?.sample?.role==='handled')
  const shop=points.at(-1)!
  const received=orders.find(o=>o.sample?.role==='tested')
  const selfSame = !!(s.selfProduced && l && !handled.length && !l.via?.length && s.fullName === l.target.fullName)
  const source=row.labelled ? noticeRole(s,l) : l && !orders.length ? '通报所列上游' : '涉案 / 上游主体'
  if (selfSame) return <ol className="map-chain indirect">
    <ChainNode point={shop} role="自产自制 · 本单位受检"
      action={()=>open({side:'supplier',id:s.id,date:l?.eventDate ?? row.incident?.date,sample:tested && l ? sampleKey(l) : undefined})}/>
  </ol>
  return <ol className={'map-chain'+(orders.length && !orders[0].sale?'':' indirect')}>
    {!s.retailOnly && <ChainNode point={points[0]} role={source} action={()=>open({side:'supplier',id:s.id,date:l?.eventDate ?? row.incident?.date,sample:tested && l ? sampleKey(l) : undefined})}/>}
    {handled.map(p=><ChainNode key={p.fullName} point={p} role={p.supply?.basis==='经销'?'经销企业':'该批经手方'}/>)}
    {!handled.length && l?.via?.map(id=><li key={id} className="buyer unnamed"><div><Waypoints size={16}/></div>
      <section><b>{intermediaries[id].name}</b></section></li>)}
    {l ? <ChainNode point={shop} role={received?'下游受检单位':tested?'受检单位':'往来方'}
      action={()=>open({side:'partner',id:l.target.id,sample:tested ? sampleKey(l) : undefined})} extra={received?.closed?<em>公告载明该店已闭店</em>:null}/>
      : orders[0] ? <ChainNode point={shop} role={orders[0].sale?'财报列名客户':'下游客户'}/> : null}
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
  const {supplier:s,link:l,incident,orders,product,date,labelled}=row
  const tested = isSampleLink(l)
  const match=useMatchedItem(tested ? l : undefined)
  const primary=tested && l ? assessment(l).primary : undefined
  const order=orders.find(o=>o.sample?.role==='tested') ?? orders[0]
  const repeatedDate=order?.when && l?.period?.startsWith(whenLabel(order)+' ') && /购进|收货/.test(l.period)
  const sources=l?.sources ?? order?.refs ?? incident?.sources ?? s.events[0].sources
  const [first,...rest]=sources
  const directory=mapDirectory(row)
  const unlinkedCount = !directory && !s.retailOnly ? supplierRows(s.id, 'unlinked').length : 0
  const selfSame = !!(s.selfProduced && l && !orders.length && !l.via?.length && s.fullName === l.target.fullName)
  const edge = tested ? (s.retailOnly ? '通告未另列标称上游，仅定位至受检单位所在行政区。' : selfSame ? '经营单位自产自制并由本单位受检，无另列外部上游。' : labelled ? '同一抽检记录列出两方，未证实直接购销。' :
    orders.length ? '' : '仅记录同一份样品，未确认直接供货。')
    : l ? '涉案往来或关联披露，未证实该商户收到具体问题批次。'
    : incident && !orders.length ? '重大涉案督办主体，官方尚未分列具体下游流向。'
    : '仅有商业往来证据，未证实客户收到过不合格样品。'
  return <aside className="map-record" data-row={row.id} aria-label="选中记录">
    <header><h2><Waypoints size={18}/>{tested?'样品关联':l || incident?'涉案与风险线索':'普通往来'}</h2>
      <div className="compact-product" aria-live="polite"><FoodArt art={l?.art??s.art}/><strong>{product}</strong><ReviewTag status={l?.reviewStatus} /></div>
      <Stepper rows={rows} pos={pos} choose={choose}/>
      {tested && l && primary ? <button className="map-compact" title="查看健康影响与实测" aria-haspopup="dialog"
        onClick={()=>showHealth(l,match?.assay[0])}>
        <span className="compact-finding">
          <span><GradeTag grade={primary.grade}/><Project link={l}/></span>
          <small>{match && <b>{primary.name} · </b>}{primary.effect}</small>
        </span>
        <ChevronRight size={16}/>
      </button> : <p className="compact-trade">{incident ? incident.status + ' · ' + incident.title : '普通往来 · 未证实涉及问题批次'}</p>}
    </header>
    <div className="record-body" key={row.id}>
      <div className="map-product" aria-live="polite">
        <FoodArt art={l?.art??s.art}/>
        <div>
          <h3>{product}<ReviewTag status={l?.reviewStatus} /></h3>
          {tested && l ? <p><Project link={l}/></p> : incident && <p className="map-case-title"><Status>{incident.status}</Status> {incident.title}</p>}
          <small>{l?.period ?? (order ? order.basis+' · '+whenLabel(order) : incident?.date ? dotDate(incident.date)+' 通报' : '')}{l?.mark && ' · 商标 '+l.mark}</small>
        </div>
      </div>
      {tested && l && <ImpactButton link={l}/>}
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
        {(l?.locator||l?.sampleId||order?.refs[0]?.locator) && <small>{l ? [l.locator,l.sampleId&&'抽样编号 '+l.sampleId].filter(Boolean).join(' · ') : order?.refs[0].locator}</small>}
        <details><summary>查看依据与说明</summary>
          <p>{l?.note ?? order?.note ?? incident?.summary}</p><p>{first.title}</p>
          {orders.length>1 && orders.map(o=><p key={o.full}>{o.full} · {o.basis} · {whenLabel(o)}</p>)}
        </details>
      </div>
    </div>
    <footer>
      {(l || incident) && <button onClick={()=>goDetails()}><FileSearch size={15}/>{tested ? '抽检档案' : '案件档案'}</button>}
      {directory ? <button onClick={()=>go('downstream',directory)}>下游关系<ArrowUpRight size={14}/></button>
        : unlinkedCount > 0 && <button onClick={()=>go('downstream',{scope:'unlinked',supplier:s.id})}>往来记录 ({unlinkedCount})<ArrowUpRight size={14}/></button>}
      {showAll && <button onClick={()=>showAll(row)}><MapPin size={14}/>全国定位</button>}
    </footer>
  </aside>
  function goDetails() {
    if (s.retailOnly && l) openDetails({side:'partner',id:l.target.id,sample:tested ? sampleKey(l) : undefined})
    else openDetails({side:'supplier',id:s.id,date:l?.eventDate ?? incident?.date,sample:tested && l ? sampleKey(l) : undefined})
  }
}

const perPage=10
type ResultsProps = StepProps & {sort:AtlasFilter['sort']; sortBy:(next:AtlasFilter['sort'])=>void}
export function MapResults({rows,pos,choose,sort,sortBy}:ResultsProps) {
  const [page,setPage]=useState(Math.floor(pos/perPage))
  const start=page*perPage, total=Math.ceil(rows.length/perPage)
  return <section className="map-table" aria-label="区域记录清单">
    <header><h2>区域记录 <span>{rows.length}</span></h2>
      <div className="map-table-tools">
        <button onClick={()=>downloadCsv(mapCsv(rows),'黑食堂-地图明细-'+rows.length+'条-'+catalogDate+'.csv')}
          aria-label="导出 CSV" title="导出全部匹配的区域记录"><Download size={15}/><span>导出 CSV</span></button>
        <SelectControl label="地图排序" icon={ChevronsUpDown} value={sort} onChange={sortBy} options={sorting}/>
      </div></header>
    <div className="map-columns map-headers" aria-hidden="true">
      <span>商品与记录结论</span><span>上游或涉案主体</span><span>受检单位或下游客户</span><span>披露日期</span><span/>
    </div>
    <ol>
      {rows.slice(start,start+perPage).map((r,i)=>{
        const { up, down } = mapEndpoints(r)
        const tested = isSampleLink(r.link)
        return <li key={r.id}>
          <button className="map-columns" aria-pressed={i+start===pos} onClick={()=>choose(i+start)}>
            <span className="table-product"><FoodArt art={r.link?.art??r.supplier.art}/>
              <span><b>{r.product}<ReviewTag status={r.link?.reviewStatus} /></b><small>{tested && r.link ? <><GradeTag grade={assessment(r.link).primary.grade}/><Project link={r.link}/></> : mapBadge(r)}</small></span></span>
            <span className="table-up"><b>{up ? up.name : '未另列上游'}</b><small>{(r.link || r.incident) && mapBadge(r)+' · '}{up ? (up.path.join(' · ')||'地区未披露') : '受检单位直抽'}</small></span>
            <span className="table-end"><b>{down ? down.name : '暂未披露下游'}</b><small>{down ? (down.path.join(' · ')||'地区未披露') : '官方尚未分列流向'}</small></span>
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
