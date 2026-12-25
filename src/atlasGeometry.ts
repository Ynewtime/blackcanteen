import { keyOf, splitArea, type AreaGroup, type AtlasItem } from './atlas.ts'
import { BASE_URL } from './env.ts'

export type Feature = [code:string, label:string, x:number, y:number, path:string, area:string]
export type Panel = {
  w:number; h:number; outline?:string; islands?:string
  regions:Feature[]; south?:[number,number,string]
}
type Bundle = Record<string,Panel>
export type MapLevel = { panel:Panel; parent:string; focus?:string; approximate?:boolean; coarseOnly?:boolean }
const pending = new Map<string,Promise<Bundle>>()
function file(key:string):Promise<Bundle> {
  const cached=pending.get(key)
  if (cached) return cached
  const work = (async()=>{
    const embedded = document.getElementById('atlas-'+key)
    if (embedded?.textContent) return JSON.parse(embedded.textContent) as Bundle
    const data=await fetch(BASE_URL + 'atlas/' + key + '.json')
    if (!data.ok) throw Error('地图 '+key+' 加载异常')
    return await data.json() as Bundle
  })()
  pending.set(key,work)
  work.catch(()=>pending.delete(key))
  return work
}

// The country outline is sufficient for a first visit. A province and its
// cities are fetched in a single additional request, including on a deep link.
export async function levelFor(area:string, options?:{ coarseOnly?:boolean }):Promise<MapLevel> {
  let panel=(await file('cn'))['100000']
  const parts=splitArea(area)
  let bundle:Bundle = {}
  for (const [i,name] of parts.entries()) {
    const region=panel.regions.find(f=>f[5]===name)
    const parent=keyOf(parts.slice(0,i))
    if (!region) return {panel,parent,approximate:true}
    if (i===0 && region[0]!=='710000') bundle=await file(region[0].slice(0,2))
    const child = bundle[region[0]]
    if (!child) return {panel,parent,focus:name,approximate:i+1<parts.length||!region[4]}
    if (options?.coarseOnly && i===parts.length-1) {
      return {panel,parent,focus:name,approximate:true,coarseOnly:true}
    }
    panel=child
  }
  return {panel,parent:area}
}

export type XY = { x:number; y:number }
export type Size = { w:number; h:number }
export type Camera = XY & { zoom:number }
export type Box = XY & Size
export const identity:Camera = {x:0,y:0,zoom:1}
export const clamp = (v:number,min:number,max:number) => Math.max(min,Math.min(max,v))
export function rectangle(a:XY,b:XY):Box {
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}
}
export function contains(rect:Box,x:number,y:number) {
  return x>=rect.x && x<=rect.x+rect.w && y>=rect.y && y<=rect.y+rect.h
}
export function project(view:Size,geo:MapLevel,camera:Camera,focus?:Box) {
  const {w,h}=view
  const panel=geo.panel
  const padding= Math.min(42,w*.06,h*.082)
  const k0=Math.min((w-padding*2)/panel.w,(h-padding*2)/panel.h)
  const target = focus && focus.w>0 && focus.h>0 ? focus : undefined
  const z = target ? clamp(Math.min(w*.57/target.w,h*.61/target.h)/k0,1,14) : 1
  const cx = target ? target.x+target.w/2 : panel.w/2
  const cy = target ? target.y+target.h/2 : panel.h/2
  const k = Math.max(.001, k0*z*camera.zoom)
  const dx = w/2 + camera.x-cx*k
  const dy = h/2 + camera.y-cy*k
  return {k,dx,dy,transform:'translate('+dx+' '+dy+') scale('+k+')',
    points:panel.regions.map(f=>({f,name:f[5],x:f[2]*k+dx,y:f[3]*k+dy}))}
}
export type DrawPoint = ReturnType<typeof project>['points'][number]
export const shadeRamp = ['#F4F4F5', '#E4E4E7', '#D4D4D8', '#A1A1AA', '#52525B', '#18181B'] as const

export function shade(n:number,max:number) {
  if (n<=0) return '#F4F4F5'
  const peak = Math.max(1,max)
  const weight = Math.log(1+n)/Math.log(1+peak)
  return weight>.89 ? '#18181B' : weight>.72 ? '#52525B' : weight>.50 ? '#A1A1AA' : weight>.28 ? '#D4D4D8' : '#E4E4E7'
}

export function isDarkShade(n:number,max:number):boolean {
  const fill = shade(n,max)
  return fill === '#52525B' || fill === '#18181B'
}
export function routeGroups(item:AtlasItem | undefined,geo:MapLevel) {
  const names=new Map<string,Set<'up'|'buyer'|'store'>>()
  const i=splitArea(geo.parent).length
  if (item) {
    // A handler precedes the shop, even when the public table lists the shop first.
    const points=[...item.points].sort((a,b)=>rank(a)-rank(b))
    for (const p of points) {
      if (keyOf(p.path.slice(0,i))!==geo.parent || !p.path[i]) continue
      const name=p.path[i]
      if (!names.has(name)) names.set(name,new Set())
      names.get(name)!.add(p.role)
    }
  }
  return names
}
const rank = (p:AtlasItem['points'][number])=>p.role==='up' ? 0 : p.supply?.sample?.role==='handled' ? 1 : 2

function overlap(a:Box,b:Box) {
  return a.x<b.x+b.w+2 && b.x<a.x+a.w+2 && a.y<b.y+b.h+2 && b.y<a.y+a.h+2
}
export type Label = DrawPoint & { rect:Box; n:number; icons:('up'|'buyer'|'store')[]; active:boolean }
// Solve collisions in rendered pixels, so district names remain readable at
// any zoom. Leader lines make displaced labels distinct from actual locations.
export function labelPositions(points:DrawPoint[],view:Size,groups:Map<string,AreaGroup>,
  highlight:ReturnType<typeof routeGroups>, boxes:Box[],pick:string[],focus?:string) {
  const compact=view.w<580
  const font=compact?11:12
  const labels:Label[]=[]
  const mobileLimit=compact ? Math.max(8,Math.floor(view.w*view.h/8500)) : Infinity
  const priority=(p:DrawPoint)=>Number(highlight.has(p.name))*100000 + Number(pick.includes(p.name))*50000 +
    (groups.get(p.name)?.items.length??0)
  const ordered=points.filter(p=>p.x>=0 && p.x<view.w && p.y>=0 && p.y<view.h && (!focus||focus===p.name))
    .sort((a,b)=>priority(b)-priority(a))
  for (const p of ordered) {
    const n=groups.get(p.name)?.items.length??0
    if (!n && !highlight.has(p.name) && p.name!==focus) continue
    if (labels.length>=mobileLimit && !highlight.has(p.name) && !pick.includes(p.name)) continue
    const icons=Array.from(highlight.get(p.name) ?? [])
    const active=icons.length>0
    const w=Math.max(icons.length*(compact?18:21)+6,p.name.length*font+9,
      n ? String(n).length*7+10 : 0)
    const h=active ? (compact?42:48) : (compact?27:31)
    const dx = p.x-w/2, dy = p.y-h/2
    let winner:Box|undefined
    const distance=active?100:compact?17:52
    for (let r=0;r<=distance&&!winner;r+=5) {
      const steps=r ? 16 : 1
      for (let t=0;t<steps;t++) {
        const a=t*2*Math.PI/steps
        const rect={x:clamp(dx+Math.cos(a)*r,4,view.w-w-4),y:clamp(dy+Math.sin(a)*r,4,view.h-h-4),w,h}
        if (Math.hypot(rect.x-dx,rect.y-dy)>distance) continue
        if (!boxes.some(b=>overlap(b,rect))) { winner=rect;break }
      }
    }
    if (!winner) continue
    labels.push({...p,rect:winner,n,active,icons})
    boxes.push(winner)
  }
  return labels
}
