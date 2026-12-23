import { type CSSProperties, useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, Handshake, Layers3, Package, Store } from 'lucide-react'
import { isSampleLink } from './data/schema.ts'
import { roleLabel, sampleRole } from './sampleContext.ts'
import { placeName } from './regions.ts'
import { connected, explainEdge, graphPages, productLabel, type Branch, type TraceEdge } from './tracing.ts'
import { EdgeBadge } from './TraceEvidence.tsx'
import { FoodArt } from './ui.tsx'

type Props = {
  active: TraceEdge
  selector?: { label:string; value:string; options:{label: string; value:string}[]; onChange:(value:string) => void }
  reverse: boolean
  rows: TraceEdge[]
  pick: (edge: TraceEdge) => void
  select: (edge: TraceEdge) => void
}

// Align connectors with the rendered nodes, including wrapped names and zoom.
// DOM buttons remain keyboard navigable. SVG is only the visual layer.
type Wire = { path: string; active: boolean; sample: boolean; report: boolean }

function Links({ groups, active, reverse }: {groups: Branch[]; active: TraceEdge; reverse: boolean}) {
  const ref = useRef<SVGSVGElement>(null)
  const id = useId().replace(/[^a-zA-Z0-9]/g,'')
  const [wires, set] = useState<Wire[]>([])
  useLayoutEffect(() => {
    const svg = ref.current!
    const board = svg.parentElement!
    const body = board.querySelector<HTMLElement>('.map-root')!
    const hubs = board.querySelectorAll<HTMLElement>('.map-group')
    const leaves = board.querySelectorAll<HTMLElement>('.map-leaf')
    function measure() {
      const origin = svg.getBoundingClientRect()
      if (!origin.width || !origin.height) return
      const items: Wire[] = []
      function line(from: Element, to: Element, highlighted: boolean, evidence: TraceEdge) {
        const a = from.getBoundingClientRect()
        const b = to.getBoundingClientRect()
        const x = a.right - origin.left, y = a.top + a.height / 2 - origin.top
        const end = b.left - origin.left, bottom = b.top + b.height / 2 - origin.top
        const mid = (x + end) / 2
        items.push({ path: ['M',x,y,'C',mid,y,mid,bottom,end - 3,bottom].join(' '),
          active: highlighted, sample: evidence.basis === '抽检关联', report: !!evidence.record?.sale })
      }
      let index = 0
      groups.forEach((branch,i) => {
        const group = branch.leaves
        const hub = hubs[i]
        const selected = connected(branch,active)
        if (reverse) line(hub, body, selected, group[0])
        else line(body, hub, selected, group[0])
        for (const edge of group) {
          const leaf = leaves[index++]
          if (reverse) line(leaf, hub, edge === active, edge)
          else line(hub, leaf, edge === active, edge)
        }
      })
      items.sort((a,b) => Number(a.active) - Number(b.active))
      set(items)
    }
    const observer = new ResizeObserver(measure)
    for (const el of [board, body, ...hubs, ...leaves]) observer.observe(el)
    measure()
    return () => observer.disconnect()
  }, [groups,active,reverse])
  return <svg className="map-wires" ref={ref} aria-hidden="true">
    <defs>{['plain','selected'].map(kind => <marker key={kind} id={id+kind} markerWidth="7" markerHeight="7"
      refX="5.5" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
      <path d="M0 0L7 3.5 0 7 1.7 3.5Z" fill={kind === 'selected' ? '#cb481e' : '#91a39c'}/>
    </marker>)}</defs>
    {wires.map(({path,active:chosen,sample,report},i) => <path key={i} d={path} fill="none"
      stroke={chosen ? (report ? '#357464' : '#cb481e') : '#a8b7b0'} strokeWidth={chosen ? 2.1 : 1.45}
      strokeDasharray={report || sample ? '5 4' : undefined} markerEnd={report || sample ? undefined : 'url(#' + id + (chosen ? 'selected':'plain') + ')'} />)}
  </svg>
}

function Middle({ branch, active, pick, style }: {
  branch: Branch; active: TraceEdge; pick: (edge: TraceEdge) => void; style?: CSSProperties
}) {
  const { leaves: [first], middle } = branch
  const report = first.record?.timing === 'report'
  const Via = first.via ? Handshake : report ? Layers3 : Package
  const className = 'map-group' + (report ? ' reported' : '') + (connected(branch,active) ? ' chosen' : '')
  const sampleBranch = !first.trade && branch.leaves.every(e => isSampleLink(e.samples?.[0]))
  const inner = <>
    <span><Via size={15} />{first.via ? '经手方' : report ? '财报客户' : first.record?.sample && branch.leaves.every(e=>e.record?.sample) ? '抽检商品' : first.trade ? '商品' : sampleBranch ? '抽检样品' : '涉及商品'}</span>
    <strong>{first.via || productLabel(first)}</strong>
    {first.via && <small>{productLabel(first)}</small>}
  </>
  return middle ? <button type="button" className={className} style={style} aria-pressed={middle === active}
    onClick={() => pick(middle)} title={middle.target.full + ' · 查看进货依据'}>
    {inner}<small className="middle-purchase">{middle.when}{middle.count > 1 ? ' 等 ' + middle.count + ' 条' : ''}</small>
  </button> : <div className={className} style={style}>{inner}</div>
}

function Counterpart({ edge, reverse, active, pick }: {
  edge: TraceEdge; reverse: boolean; active: TraceEdge; pick: (edge: TraceEdge) => void
}) {
  const title = reverse ? edge.supplier.name : edge.target.name
  const area = reverse ? placeName(edge.supplier.place, true) : edge.target.place
  const role = edge.trade && sampleRole(edge.trade)
  return <button type="button" className={'map-leaf' + (edge.record?.sale ? ' reported' : '')} aria-pressed={edge === active}
      onClick={() => pick(edge)} title={title + ' · ' + (area || explainEdge(edge))}>
    <span className="map-leaf-name">{reverse ? <FoodArt art={edge.art}/> : <Store size={15}/>}
      <strong>{title}</strong></span>
    {edge.trade && <span className={'leaf-role role-label ' + role}>
      {edge.record?.sale ? '仅公司交易，未证实涉及该批次' : roleLabel(edge.trade,reverse)}
    </span>}
    <span className="map-leaf-meta"><EdgeBadge edge={edge}/><span>{edge.when}{edge.count > 1 && ' 等 ' + edge.count + ' 条'}</span></span>
  </button>
}

export function TraceGraph({rows, active, reverse, pick, select, selector}: Props) {
  const {supplier,target,trade} = active
  const pages = graphPages(rows, reverse)
  const page = pages.findIndex(branches => branches.some(branch => connected(branch,active)))
  const branches = pages[page]
  const visible = branches.flatMap(group => group.leaves)
  const many = pages.length > 1
  const mixed = new Set(visible.map(e=>e.trade && sampleRole(e.trade))).size > 1
  const title = reverse && rows.some(e => e.target.name !== target.name) ? target.full : target.name
  const root = <>
    <span className="root-art">{reverse ? <Store size={29}/> : <FoodArt art={active.art}/>}</span>
    <small className={selector ? 'root-chooser' : ''}>{selector ? <>
      {reverse ? '切换下游' : '切换供应商'} {Number(selector.value)+1}/{selector.options.length}<ChevronDown size={14}/>
    </> : reverse ? trade ? '下游主体' : isSampleLink(active.samples?.[0]) ? '被抽样商户' : '关联往来方' : trade ? '供应商' : '关联上游'}</small>
    <strong>{reverse ? title : supplier.name}</strong>
    <span className="root-area">{reverse ? active.record?.sale ? '财报客户' : target.role : placeName(supplier.place, true)}</span>
    {selector && <select aria-label={selector.label} value={selector.value} onChange={e => selector.onChange(e.currentTarget.value)}>
      {selector.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>}
  </>
  let start = 1
  return <div className={'map-stage' + (trade ? active.record?.sale ? ' report' : '' : ' sample') + (reverse ? ' reverse' : '') + (mixed ? ' mixed' : '')}>
    <div className="map-board" style={{gridTemplateRows:'repeat(' + visible.length + ', minmax(5.4rem, auto))'}}>
      <div className="map-root" style={{gridColumn:reverse ? 3 : 1, gridRow:'1/-1'}}>{root}</div>
      {branches.map(branch => {
        const row = start
        start += branch.leaves.length
        return <Middle key={branch.leaves[0].key} branch={branch} active={active} pick={pick}
          style={{gridRow: row + ' / span ' + branch.leaves.length, gridColumn:2}}/>
      })}
      {visible.map(edge => <Counterpart edge={edge} reverse={reverse} active={active} pick={pick} key={edge.key}/>)}
      <Links groups={branches} reverse={reverse} active={active}/>
    </div>
    <div className="map-narrow">
      <div className="map-root">{root}</div>
      {branches.map(branch => <div key={branch.leaves[0].key} className={'mobile-branch' + (branch.leaves[0].record?.sale ? ' reported' : '') + (connected(branch,active) ? ' chosen' : '')}>
        <Middle branch={branch} active={active} pick={pick}/>
        {branch.leaves.map(edge => <Counterpart edge={edge} reverse={reverse} active={active} pick={pick} key={edge.key}/>)}
      </div>)}
    </div>
    {(!trade || many) && <div className="map-key">
      {!trade && <span><i className="dashed-wire"/>虚线仅表示抽检关联</span>}
      {many && <div className="map-pager">
        <button disabled={!page} onClick={() => select(pages[page-1][0].leaves[0])}>上一组</button>
        <span>{page+1} / {pages.length}</span>
        <button disabled={page + 1 >= pages.length} onClick={() => select(pages[page+1][0].leaves[0])}>下一组</button>
      </div>}
    </div>}
  </div>
}
