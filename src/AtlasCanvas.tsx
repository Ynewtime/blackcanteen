import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Factory, Store, Truck, Maximize2, Minimize2, Minus, Plus, RotateCcw, Scan, X, MapPin, ArrowRight, Link2 } from 'lucide-react'
import { branch, type AreaGroup, type AtlasFilter, type AtlasItem } from './atlas.ts'
import { clamp, contains, identity, labelPositions, levelFor, project, rectangle, routeGroups, shade,
  type Box, type Camera, type DrawPoint, type MapLevel, type XY } from './atlasGeometry.ts'
import { FoodArt } from './ui.tsx'
import { useApp } from './state.ts'
import { isSampleLink, noticeRole } from './data/schema.ts'

export const pointIcons = {up:Factory, buyer:Truck, store:Store}
export const colors = {up:'#205442',buyer:'#275d88',store:'#c44317'}
type Props = {
  area:string; pick:string[]; groups:Map<string,AreaGroup>; chosen?:AtlasItem
  layer:AtlasFilter['layer']; change:(patch:Partial<AtlasFilter>,push?:boolean)=>void
  fullscreen:boolean; toggleFullscreen:()=>void
}
type Drag = { id:number; start:XY; camera:Camera; name?:string }
type Hover = { name:string; x:number; y:number }
function point(e:PointerEvent<SVGSVGElement>) {
  const rect=e.currentTarget.getBoundingClientRect()
  return {x:e.clientX-rect.left,y:e.clientY-rect.top}
}
function targetName(e:PointerEvent<SVGSVGElement>) {
  return (e.target as Element).closest<SVGElement>('[data-area]')?.dataset.area
}

function LoadingMap({failed,retry}:{failed:boolean;retry:()=>void}) {
  return <div className="atlas-stage atlas-loading" role="status">
    <MapPin size={28}/>
    {failed?<><b>地图暂未载入</b><span>仍可使用上方地区选择器和下方记录。</span>
      <button className="secondary small" onClick={retry}>重新加载</button></>:'正在载入地图…'}
  </div>
}

export function AtlasCanvas(props:Props) {
  const [geo,setGeo]=useState<MapLevel>()
  const [failed,setFailed]=useState(false)
  const [tries,retry]=useState(0)
  useEffect(()=>{
    let cancelled=false
    setFailed(false)
    levelFor(props.area).then(data=>{ if (!cancelled) setGeo(data) },
      ()=>{ if (!cancelled) setFailed(true) })
    return ()=>{cancelled=true}
  },[props.area,tries])
  return geo ? <Canvas {...props} geo={geo}/> : <LoadingMap failed={failed} retry={()=>retry(n=>n+1)}/>
}

function arc(p:DrawPoint,q:DrawPoint) {
  const dx=q.x-p.x,dy=q.y-p.y
  const ratio=Math.min(.54,82/Math.max(1,Math.hypot(dx,dy)))
  return 'M'+p.x+' '+p.y+'Q'+((q.x+p.x)/2-dy*ratio)+' '+((q.y+p.y)/2+dx*ratio)+' '+q.x+' '+q.y
}
import { assessment } from './health/impact.ts'
import { GradeTag, Project } from './health/Health.tsx'

function Preview({group,row:r}:{group:AreaGroup;row:AtlasItem}) {
  if (!r) return null
  const last=r.points.at(-1)!
  const tested = isSampleLink(r.link)
  return <>
    <div><strong>{group.name}</strong><span>{group.items.length} 条记录</span></div>
    <b><FoodArt art={r.link?.art??r.supplier.art}/>{r.product}</b>
    {tested && r.link && <span className="preview-grade"><GradeTag grade={assessment(r.link).primary.grade}/><Project link={r.link}/></span>}
    {!tested && r.incident && <span className="preview-grade">{r.incident.status} · {r.incident.title}</span>}
    <span>{r.supplier.retailOnly ? last.name : r.supplier.name}</span>
    <small>{r.orders.length && !r.orders[0].sale?<ArrowRight size={13}/>:<Link2 size={13}/>}
      {r.labelled?(noticeRole(r.supplier,r.link).slice(0,-1)+'关联'):tested?'抽检不合格记录':r.link?r.link.evidence:r.incident&&!r.orders.length?r.incident.status:'未证实关联问题批次'}</small>
    {r.points.length > 1 && <span>{last.name}</span>}
  </>
}
function Canvas({pick,area,groups,chosen,geo,layer,change,fullscreen,toggleFullscreen}:Props & {geo:MapLevel}) {
  const { notify }=useApp()
  const root=useRef<HTMLDivElement>(null)
  const focused=useRef<SVGPathElement>(null)
  const [focusBox,setFocusBox]=useState<Box>()
  const [view,size]=useState({w:800,h:540})
  const [boxMode,select]=useState(false)
  const [box,setBox]=useState<Box>()
  const [camera,setCamera]=useState<Camera>(identity)
  const [hover,setHover]=useState<Hover>()
  const drag=useRef<Drag|undefined>(undefined)
  const {panel,focus}=geo
  const canPick = !focus && geo.parent===area && [...groups.values()].some(g=>g.items.length && panel.regions.some(f=>f[5]===g.name))
  const canPan=camera.zoom>1 || !!focusBox
  const cameraMoved = camera.zoom > 1 || Math.abs(camera.x) > 0.5 || Math.abs(camera.y) > 0.5
  const compact=view.w<580
  useLayoutEffect(()=>{
    const el=root.current!
    const measure=()=>size({w:Math.max(200,el.clientWidth),h:Math.max(210,el.clientHeight)})
    const ro=new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return ()=>ro.disconnect()
  },[])
  const selection=pick.join('/')
  useLayoutEffect(()=>{
    setCamera(identity)
    setHover(undefined)
    const fit=focused.current?[focused.current]:
      [...root.current!.querySelectorAll<SVGPathElement>('.map-polygons path[data-area]')].filter(p=>pick.includes(p.dataset.area!))
    const bounds=fit.map(p=>p.getBBox()).filter(b=>b.width>0 && b.height>0)
    if (!bounds.length) {setFocusBox(undefined);return}
    const x=Math.min(...bounds.map(b=>b.x)),y=Math.min(...bounds.map(b=>b.y))
    setFocusBox({x,y,w:Math.max(...bounds.map(b=>b.x+b.width))-x,h:Math.max(...bounds.map(b=>b.y+b.height))-y})
  },[selection,geo])
  useEffect(()=>{
    function escape(e:KeyboardEvent) {
      if (e.key!=='Escape') return
      if (boxMode || box || drag.current) { select(false);setBox(undefined);drag.current=undefined;setHover(undefined) }
      else if (fullscreen) toggleFullscreen()
    }
    document.addEventListener('keydown',escape)
    return ()=>document.removeEventListener('keydown',escape)
  },[boxMode,box,fullscreen,toggleFullscreen])
  const {transform,points}=useMemo(()=>project(view,geo,camera,focusBox),[view,geo,camera,focusBox])
  const activeGroups = useMemo(()=>focus || geo.approximate ? new Map<string,AreaGroup>() : groups,[groups,geo,focus])
  const hovered=hover && (!pick.length || pick.includes(hover.name)) ? activeGroups.get(hover.name) : undefined
  const preview=chosen && hovered?.items.includes(chosen) ? chosen : hovered?.items[0]
  const extensions=!focus && !geo.approximate
    ? [...groups.values()].filter(g=>g.items.length && !panel.regions.some(f=>f[5]===g.name)) : []
  const route=routeGroups(preview ?? chosen,geo)
  const line=[...route.keys()].map(n=>points.find(p=>p.name===n)).filter((p):p is DrawPoint=>!!p)
  const insetWidth=compact?49:76
  const insetHeight=compact?66:95
  const south=panel.south
  const inset={x:view.w-insetWidth-11,y:view.h-insetHeight-10,w:insetWidth,h:insetHeight}
  const avoid=[{x:view.w-52,y:8,w:48,h:168},{x:8,y:8,w:85,h:37}]
  if (south) avoid.push(inset)
  const labels=labelPositions(points,view,activeGroups,route,avoid,pick,focus)
  const inside=new Set(labels.filter(p=>Math.hypot(p.rect.x+p.rect.w/2-p.x,p.rect.y+p.rect.h/2-p.y)<15).map(p=>p.name))
  const peak = Math.max(1,...Array.from(activeGroups.values(),g=>g.items.length))
  function zoom(factor:number) {
    setHover(undefined)
    setCamera(c=>{
      const zoom=clamp(c.zoom*factor,1,6)
      return zoom===1 ? identity : {x:c.x*zoom/c.zoom,y:c.y*zoom/c.zoom,zoom}
    })
  }
  function begin(e:PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button!==0) return
    setHover(undefined)
    drag.current={start:point(e),camera,id:e.pointerId,name:targetName(e)}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e:PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return
    const p=point(e)
    const d=drag.current
    if (!d) {
      if (!boxMode && e.pointerType!=='touch') {
        const name=targetName(e)
        setHover(name?{...p,name}:undefined)
      }
      return
    }
    if (boxMode) setBox(rectangle(d.start,p))
    else if (canPan) {
      const x=d.camera.x+p.x-d.start.x,y=d.camera.y+p.y-d.start.y
      const hx=view.w*camera.zoom*.53,hy=view.h*camera.zoom*.53
      setCamera({...d.camera,x:clamp(x,-hx,hx),y:clamp(y,-hy,hy)})
    }
  }
  function cancel() {
    drag.current=undefined
    setBox(undefined)
  }
  function end(e:PointerEvent<SVGSVGElement>) {
    const d=drag.current
    if (!d || d.id!==e.pointerId) return
    const range=rectangle(d.start,point(e))
    cancel()
    if (boxMode) {
      const names=points.filter(p=>activeGroups.get(p.name)?.items.length && contains(range,p.x,p.y)).map(p=>p.name)
      if (!names.length) {notify('框内没有选中地区中心点，请扩大范围再试');return}
      select(false)
      change({pick:names},true)
    } else if (d.name && range.w+range.h<9) {
      if (activeGroups.get(d.name)?.items.length) change({area:branch(area,d.name),pick:[]},true)
      else if (!focus && !geo.approximate) notify(d.name+'没有符合当前条件的记录')
    }
  }
  const tipWidth=compact?190:230
  return <><div className={'atlas-stage'+(boxMode?' brushing':'')+(canPan?' pannable':'')} ref={root}>
    <svg className="atlas-drawing" viewBox={'0 0 '+view.w+' '+view.h}
      role="img" aria-label={(area.replaceAll('/',' · ') || '全国')+'行政区示意图，可用上方地区选择器逐级浏览'}
      onPointerDown={begin} onPointerMove={move} onPointerLeave={()=>setHover(undefined)}
      onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}>
      <g transform={transform} className="map-polygons" fillRule="evenodd">
        {panel.outline && <path className="area-base" d={panel.outline}/>}
        {panel.regions.map(([id,,,,d,name])=>{
          const n=activeGroups.get(name)?.items.length??0
          const picked=pick.includes(name)
          const hot=name===hover?.name && n>0
          const dim=focus ? name!==focus : !!pick.length && !picked
          return d && <path key={id} ref={name===focus?focused:undefined} data-area={name} d={d}
            className={(n?'interactive ':'')+(picked || hot || focus===name?'selected':'')}
            fill={dim?'#ebeee9':hot?'#efb58f':focus===name?'#8cb8a2':shade(n,peak)}/>
        })}
        {panel.islands && <path className="map-islands" d={panel.islands}/>}
      </g>
      {south && <g transform={'translate('+inset.x+' '+inset.y+')'} className="map-inset" pointerEvents="none">
        <rect width={inset.w} height={inset.h} rx="5"/>
        <svg x="3" y="3" width={inset.w-6} height={inset.h-19} viewBox={'0 0 '+south[0]+' '+south[1]}>
          <path d={south[2]} fillRule="evenodd"/>
        </svg>
        <text x={inset.w/2} y={inset.h-5} textAnchor="middle">南海诸岛</text>
      </g>}
      <g className="atlas-arcs" pointerEvents="none">
        {line.slice(1).map((p,i)=><g key={i}>
          <path className="halo" d={arc(line[i],p)}/>
          <path strokeDasharray={!(preview??chosen)?.orders.length || (preview??chosen)?.orders[0]?.sale?'5 5':undefined} d={arc(line[i],p)}/>
        </g>)}
      </g>
      {(boxMode || focus || activeGroups.size>0) && <g className="area-dots">
        {points.filter(p=> (boxMode || !inside.has(p.name)) && (activeGroups.get(p.name)?.items.length || focus===p.name)).map(p=>
          <circle key={p.name} data-area={p.name} cx={p.x} cy={p.y} r={boxMode?4:2.7}/>)}
      </g>}
      {!boxMode && labels.map(({x,y,name,n,icons,rect,active})=>{
        const mx=rect.x+rect.w/2,my=rect.y+rect.h/2
        const line=Math.hypot(mx-x,my-y)>13
        const span=compact?18:21
        const marked=pick.includes(name) || name===focus
        const hasTitle=active || line || marked || hover?.name===name
        const dim=pick.length && !marked && !active
        const dark=!dim && n && shade(n,peak)==='#386957'
        return <g className={'geo-label'+(active?' pinned':'')+(marked?' marked':'')+(dim?' subdued':'')}
          key={name} data-area={name} transform={'translate('+mx+' '+my+')'}>
          {line && <path d={'M0 0L'+(x-mx)+' '+(y-my)} pointerEvents="none"/>}
          <rect x={-rect.w/2} y={-rect.h/2} width={rect.w} height={rect.h} rx="6" opacity={hasTitle?1:0}/>
          {active && icons.map((role,i)=>{
            const Icon=pointIcons[role]
            return <g key={role} data-role={role} transform={'translate('+((i-(icons.length-1)/2)*span)+' '+(compact?-9:-10)+')'}>
              <circle r={compact?8.4:9.5} fill={colors[role]}/><Icon x="-6" y="-6" size={12} color="#fff" strokeWidth={2.2}/>
            </g>
          })}
          <text className={hasTitle?'':'area-name'} y={active?(compact?12:15):n?-2:4} fill={dark&&!hasTitle?'white':'#183b30'} textAnchor="middle">{name}</text>
          {!active && n>0 && <text className="geo-count" y={compact?10:12} fill={dark&&!hasTitle?'#fafafa':'#25493e'} textAnchor="middle">{n}</text>}
        </g>
      })}
      {box && <rect {...box} className="map-box"/>}
    </svg>
    {canPick && <button className="brush-switch" aria-pressed={boxMode} onClick={()=>{setHover(undefined);select(!boxMode)}}>
      {boxMode?<X size={15}/>:<Scan size={16}/>}{boxMode?'取消':'框选'}</button>}
    <div className="map-controls">
      <div className="map-zoom">
        <button aria-label="放大地图" title="放大" disabled={camera.zoom>=6} onClick={()=>zoom(1.48)}><Plus size={18}/></button>
        <button aria-label="缩小地图" title="缩小" disabled={camera.zoom<=1} onClick={()=>zoom(1/1.48)}><Minus size={18}/></button>
        <button aria-label="恢复地图视野" title="恢复默认视野" disabled={!cameraMoved} onClick={()=>setCamera(identity)}><RotateCcw size={15}/></button>
      </div>
      <button className="map-expand" aria-label={fullscreen?'退出全屏':'全屏查看地图'} aria-pressed={fullscreen}
        title={fullscreen?'退出全屏 (Esc)':'全屏查看地图'} onClick={toggleFullscreen}>
        {fullscreen?<Minimize2 size={15}/>:<Maximize2 size={15}/>}
      </button>
    </div>
    {boxMode && <span className="brush-help" role="status">拖动框选地区中心点</span>}
    {hover && hovered && preview && !boxMode ? <div className="map-preview" style={{
      width:tipWidth,left:clamp(hover.x+(hover.x>view.w/2?-tipWidth-17:17),6,view.w-tipWidth-6),
      top:clamp(hover.y-57,6,view.h-245)}}>
      <Preview group={hovered} row={preview}/>
    </div> : null}
    {!boxMode && (geo.approximate || focus || !canPick || layer!=='any') && <div className="atlas-scale-note">
      {geo.approximate?'未匹配到精确区界，保留上级示意':focus?'已聚焦至'+focus:!canPick?'当前条件下没有更细的地区记录':'浅色区域可能含其他角色'}
    </div>}
  </div>
  {!!extensions.length && !pick.length && <div className="map-extensions">
    <span>未单列区界</span>
    {extensions.map(g=><button key={g.key} onClick={()=>change({area:g.key,pick:[]},true)}>
      <MapPin size={14}/>{g.name} · {g.items.length} 条
    </button>)}
  </div>}
  </>
}
