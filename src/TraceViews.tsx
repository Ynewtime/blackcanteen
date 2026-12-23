import { SampleNotice } from './SampleNotice.tsx'
import { roleLabel } from './sampleContext.ts'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChartNoAxesGantt, Columns3, ArrowRightLeft, Route, LayoutGrid, List, Network, Store, Warehouse } from 'lucide-react'
import { Disclosure } from './Disclosure.tsx'
import { type Mode } from './catalog.ts'
import { scopedRows, type DirectoryScope } from './downstream.ts'
import { placeName } from './regions.ts'
import { groupEdges, type Pivot, type TraceEdge, type TraceMode } from './tracing.ts'
import { EdgeBadge, TraceEvidence } from './TraceEvidence.tsx'
import { TraceGraph } from './TraceGraph.tsx'
import { FoodArt, Modal } from './ui.tsx'

const options = [
  { key:'graph', name:'关系图', button:'关系图视图', icon:Network, description:'看上下游和经手方的连接' },
  { key:'columns', name:'分栏', button:'分栏视图', icon:Columns3, description:'逐家核对主体和原始证据' },
  { key:'timeline', name:'时间线', button:'时间线视图', icon:ChartNoAxesGantt, description:'按时间展开各次记录' },
  { key:'cards', name:'卡片', button:'卡片视图', icon:LayoutGrid, description:'按主体查看卡片' },
  { key:'list', name:'列表', button:'列表视图', icon:List, description:'紧凑显示明细' },
] as const

export function TraceSwitch({ value, onChange, trade = false }: {
  value: Mode; onChange: (value: Mode) => void; trade?: boolean
}) {
  if (!trade) {
    const { icon:Icon, name } = options.find(o => o.key === value)!
    return <Disclosure className="mode-picker" label={'切换视图，' + name} trigger={<><Icon size={16}/>{name}<ChevronDown size={14}/></>}>
      {options.map(({key,name,button,icon:Glyph,description}) =>
        <button key={key} aria-label={button} title={description} aria-pressed={value === key} onClick={() => onChange(key)}>
          <Glyph size={17}/><span>{name}</span>
        </button>)}
    </Disclosure>
  }
  return <div className="trace-switch" role="group" aria-label="显示方式">
    {options.filter(x => x.key !== 'cards').map(({key,name,button,icon:Icon,description}) =>
      <button key={key} aria-pressed={value === key} aria-label={button} title={description} onClick={() => onChange(key)}>
        <Icon size={16}/><span>{name}</span>
      </button>)}
  </div>
}

type Props = {
  scope?:DirectoryScope
  mode: Exclude<TraceMode, 'timeline'>
  rows: TraceEdge[]
  pivot: Pivot
  focus: string
  onSelect: (focus: string, pivot: Pivot) => void
}

function EntityName({edge, upstream}: {edge: TraceEdge; upstream: boolean}) {
  return <div className="trace-name">
    {upstream ? <FoodArt art={edge.art}/> : <span className="trace-shop"><Store size={17}/></span>}
    <div><strong>{upstream ? edge.supplier.name : edge.target.name}</strong>
      <small>{upstream ? placeName(edge.supplier.place, true) : edge.target.place || edge.target.role}</small>
    </div>
  </div>
}

import { isSampleLink } from './data/schema.ts'
import { ImpactButton } from './health/Health.tsx'

function EvidenceColumn({ edge, reverse, pivot, outside, scope }:{scope?:DirectoryScope; edge:TraceEdge; reverse:boolean; pivot:()=>void; outside:number}) {
  return <div className="trace-proof-pane" key={edge.key} role="region" aria-label="所选关系的原文与路径" tabIndex={0}>
    <TraceEvidence edge={edge} reverse={reverse} pivot={pivot} outside={outside} scope={scope}/>
  </div>
}

export function TraceViews({mode,rows,focus,pivot,onSelect,scope}: Props) {
  const [show, setShow] = useState(false)
  const rails = useRef<HTMLDivElement>(null)
  const reverse = pivot === 'down'
  const trade = !!rows[0]?.trade
  const groups = groupEdges(rows, pivot)
  const active = rows.find(e => e.key === focus) ?? rows[0]
  const index = groups.findIndex(g => g.includes(active))
  const current = groups[index]
  const choose = (edge: TraceEdge) => onSelect(edge.key, pivot)
  const turn = () => onSelect(active.key, reverse ? 'up' : 'down')
  useEffect(() => {
    const pane = rails.current
    if (!pane) return
    for (const el of pane.querySelectorAll<HTMLElement>('.trace-rail-list')) {
      const item = el.querySelector<HTMLElement>('[aria-pressed=true]')
      if (item && (item.offsetTop < el.scrollTop || item.offsetTop + item.offsetHeight > el.scrollTop + el.clientHeight)) {
        el.scrollTop = item.offsetTop - Math.max(0,(el.clientHeight-item.offsetHeight)/2)
      }
    }
  },[focus,pivot,index,mode])
  useEffect(() => {
    if (!show) return
    const narrow = window.matchMedia('(max-width: 1050px)')
    const check = () => { if (!narrow.matches) setShow(false) }
    narrow.addEventListener('change', check)
    return () => narrow.removeEventListener('change', check)
  },[show])
  if (!rows.length) return null
  // A pivot keeps the filters. When they conceal another documented
  // counterparty offer an explicit, reversible jump to the full directory.
  const full = trade ? scopedRows(scope).filter(r => reverse ? r.supplier.id === active.supplier.id :
    r.latest.full === active.target.full).length : 0
  const inScope = rows.filter(e => reverse ? e.supplier.id === active.supplier.id : e.target.key === active.target.key).length
  const outside = full > inScope ? full : 0

  const list = mode === 'columns'
  const allSamples = !trade && rows.every(e => isSampleLink(e.samples?.[0]))
  const upName = trade ? '供应商' : '关联上游'
  const downName = trade ? '下游主体' : allSamples ? '被抽样商户' : '关联商户'
  const primary = reverse ? downName : upName
  const secondary = reverse ? upName : downName
  const options = groups.map(([item],i) => ({value: String(i),
    label: (reverse ? item.target.name : item.supplier.name) + '（' + groups[i].length + '）'}))
  const select = (edge: TraceEdge) => {
    choose(edge)
    if (window.matchMedia('(max-width: 1050px)').matches) setShow(true)
  }
  const selector = groups.length > 1 ? {
    label:'切换' + primary, value:String(index), options, onChange:(n:string) => choose(groups[Number(n)][0]),
  } : undefined
  const title = trade ? '供货' : allSamples ? '抽检' : '溯源'
  const salesOnly = trade && current.every(edge=>!!edge.record?.sale)
  return <section className={'trace-stage ' + (list ? 'split-stage' : 'graph-stage')} aria-label={title + (list ? '分栏对照' : '关系图')}>
    <div className="trace-browser">
      <header className="trace-bar">
        <div className="trace-context">
          <h2><Route size={19}/>{salesOnly ? '客户关系' : title + (list ? '对照' : '路径')}</h2>
          {!list && <span>{current.length} 个{secondary}</span>}
        </div>
        <button className="trace-turn" onClick={turn}><ArrowRightLeft size={15}/>{reverse ?
          trade ? '从供应商查' : '从上游查' : trade ? '从下游查' : '从商户查'}</button>
      </header>
      {active.trade ? <SampleNotice row={active.trade} cited={active.record?.refs[0].url}/> :
        isSampleLink(active.samples[0]) && <div className="sample-mobile"><ImpactButton link={active.samples[0]} variant="card"/></div>}
      <div className="trace-stage-body" ref={rails}>
        {list ? <>
          <div className="trace-rail rail-one">
            <h3><Warehouse size={16}/>{primary}<span>{groups.length}</span></h3>
            <div className="trace-rail-list" role="region" aria-label={primary + '列表'} tabIndex={0}>
              {groups.map((g,i) => <button key={g[0].key} aria-pressed={i === index} onClick={() => choose(g[0])}>
                <EntityName edge={g[0]} upstream={!reverse}/>
                <span className="rail-count">{g.length}</span>
              </button>)}
            </div>
          </div>
          <div className="trace-rail rail-two">
            <h3><Network size={16}/>{secondary}<span>{current.length}</span></h3>
            <div className="trace-rail-list" role="region" aria-label={secondary + '列表'} tabIndex={0}>
              {current.map(edge => <button key={edge.key} aria-pressed={edge.key === active.key} onClick={() => select(edge)}>
                <EntityName edge={edge} upstream={reverse}/>
                <span className="rail-path">{edge.via ? '经 ' + edge.via + ' · ' : ''}{edge.product}{edge.trade && ' · ' + roleLabel(edge.trade,reverse)}</span>
                <span className="rail-date"><EdgeBadge edge={edge}/>{edge.when}{edge.count > 1 && ' 等 ' + edge.count + ' 条'}</span>
              </button>)}
            </div>
          </div>
        </> : <TraceGraph rows={current} active={active} reverse={reverse} pick={select} select={choose} selector={selector}/>}
      </div>
    </div>
    <EvidenceColumn edge={active} reverse={reverse} pivot={turn} outside={outside} scope={scope}/>
    {show && <Modal title={active.record?.sale ? '客户关系与凭据' : title + '路径与凭据'} close={() => setShow(false)} drawer>
      <TraceEvidence edge={active} reverse={reverse} close={() => setShow(false)} pivot={turn} outside={outside} scope={scope}/>
    </Modal>}
  </section>
}
