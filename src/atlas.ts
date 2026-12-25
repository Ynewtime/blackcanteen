import { isAutoLink, isCaseEvent, isSampleLink, noticeRole, type Category, type Incident, type Link, type Supplier } from './data/schema.ts'
import { asGrade, type Grade } from './health/profiles.ts'
import { matchesGrade } from './health/impact.ts'
import { categories, edgeFields, incidentFor, normalized, reviewFilters, searchTerms, type Edge, type ReviewFilter } from './catalog.ts'
import { byName, placePath } from './regions.ts'
import { locationTerms, separator } from './directoryRegions.ts'
import {statusAt, type DirectoryFilter} from './downstream.ts'
import { supplies } from './data/downstream/index.ts'
import type { Supply } from './data/downstream/schema.ts'
import { catalogDate, intermediaries, suppliers } from './data/index.ts'

export const roles = { up:'供应商与生产商', buyer:'下游企业', store:'品牌与商户' } as const
export type PointRole = keyof typeof roles
export const layers = { any:'全部角色', ...roles }
export const ranges = {
  samples:'全部风险记录', failed:'抽检不合格样品', cases:'涉案督办与风险线索',
  linked:'有供货依据的样品', recent:'近期供货样品', disposal:'核查处置记录',
  labels:'仅标称生产或进口', other:'未关联批次的往来', all:'全部（含普通往来）',
} as const
export type AreaPoint = {
  role: PointRole; path: string[]; name: string; fullName: string; supply?: Supply
  basis?: 'name' | 'addr'
}
export type AtlasItem = {
  id: string; supplier: Supplier; link?: Link; incident?: Incident; orders: Supply[]; points: AreaPoint[]
  product: string; category: Category; date: string; terms: string; labelled: boolean
}
export type AtlasFilter = {
  q: string; year: string; grade: Grade|''; range: keyof typeof ranges; layer: keyof typeof layers; category: Category | ''
  review: ReviewFilter; area: string; pick: string[]; row: string; sort: 'across' | 'latest' | 'earliest'
}
export const mapDefaults: AtlasFilter = {q:'',year:'',grade:'',range:'samples',layer:'any',category:'',review:'',area:'',pick:[],row:'',sort:'across'}

export const keyOf = (path:string[]) => path.join('/')
export const splitArea = (key: string) => key ? key.split('/') : []
export const inArea = (path:string[], key:string) => !key || keyOf(path) === key || keyOf(path).startsWith(key+'/')
export const branch = (area:string, key:string) => area ? area+'/'+key : key
const asArea = (parts:string[]) => parts.map((n,i)=>i===2 && n==='经开区' ? '经济技术开发区' : n)
const toPath = (s:string) => s ? asArea(s.split(separator)) : []
const textIndex = (fields:(string|undefined)[]) =>
  [...new Set(fields.filter(Boolean).map(f=>normalized(f!)))].join('\n')

export function mapRowId(s:Supplier, l:Link) {
  if (l.rowId) return l.rowId
  // Older releases can include two samples from the same unit on the same day.
  const part = s.links.findIndex(r=>r.target.id===l.target.id && r.eventDate===l.eventDate &&
    r.item===l.item && r.period===l.period && r.sampleId===l.sampleId && r.locator===l.locator)
  return [s.id,l.target.id,l.eventDate,part].join('.')
}
export const edgeId = (l:Edge) => mapRowId(l.supplier,l)

function tagPoint(role:PointRole, s:Supply): AreaPoint {
  return {role,path:toPath(s.place),name:s.name,fullName:s.full,supply:s}
}
// A sample is counted once, including when it has both a named handler and a
// tested recipient. An unrelated purchase has its own entry and no sample pointer.
function entry(supplier:Supplier,link:Link|undefined,orders:Supply[],id:string,incident?:Incident): AtlasItem {
  const product = link?.item ?? orders[0]?.product ?? supplier.food
  const category = link?.category ?? orders[0]?.category ?? supplier.category
  const event = incident ?? (link ? incidentFor(supplier,link) : undefined)
  const date = event?.date ?? orders[0]?.refs[0].date ?? supplier.events[0].date
  const points:AreaPoint[] = []
  if (!supplier.retailOnly) {
    points.push({role:'up',name:supplier.name,fullName:supplier.fullName,
      path:asArea(placePath(supplier.place)),basis:supplier.place.basis})
  }
  for (const order of orders) {
    const p = tagPoint('buyer',order)
    if (order.sample?.role==='tested' && link?.target.place) {
      p.path=asArea(placePath(link.target.place))
      p.basis=link.target.place.basis
    }
    points.push(p)
  }
  if (link) {
    const { target }=link
    points.push({role:'store',path:asArea(placePath(target.place)),name:target.name,fullName:target.fullName || target.name,
      basis:target.place?.basis})
  }
  const labelled = !!(link && isSampleLink(link) && !supplier.retailOnly && !supplier.selfProduced && !orders.length && noticeRole(supplier,link))
  const terms = textIndex([
    ...searchTerms({...supplier,keywords:[]}), ...supplier.keywords ?? [], category, date, product,
    event?.title, event?.summary, event?.status,
    ...(link ? [...edgeFields(link),link.issue, link.outcome,link.finding ?? event?.title,
      ...link.sources.map(s=>s.publisher), ...link.via?.map(key=>intermediaries[key]?.name) ?? []] : []),
    ...orders.flatMap(o=>[o.name,o.full,o.product,o.sale?.brand,o.via,o.when,o.basis]),
    ...points.flatMap(p=>locationTerms(p.path.join(separator))),
  ])
  return {id,supplier,link,incident:event,orders,points,product,category,date,terms,labelled}
}

// The directory groups transactions by legal parties. Multiple lots can share
// the same supplier, customer and disclosure date. Retain the exact public
// sample number/locator in this case, and the product for non-sample purchases.
export function mapDirectory(row:AtlasItem):Partial<DirectoryFilter> | undefined {
  const {link,supplier,orders}=row
  const order=orders.find(o=>o.sample?.role==='tested') ?? orders[0]
  if (!order) return
  const multiple = link && supplier.links.some(l=>l!==link && l.eventDate===link.eventDate && l.target.id===link.target.id)
  const q = link ? multiple ? link.sampleId || link.locator || link.item : '' : order.sale ? '' : order.product
  return { scope:link?'linked':'all', supplier:supplier.id, incident:link?.eventDate, q,
    focus:supplier.id+'/'+order.full, view:'graph' }
}

function buildAtlas() {
  const groups = new Map<string,Supply[]>()
  for (const row of supplies) {
    const key = row.id
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key)!.push(row)
  }
  const records:AtlasItem[] = []
  for (const supplier of suppliers) {
    const group=groups.get(supplier.id) ?? []
    for (const l of supplier.links) {
      const orders=group.filter(({sample:r})=>r && r.target===l.target.id && r.date===l.eventDate && (!r.rowId || r.rowId===l.rowId))
      records.push(entry(supplier,l,orders,mapRowId(supplier,l)))
    }
    if (!supplier.links.length && supplier.events.some(isCaseEvent)) {
      records.push(entry(supplier,undefined,[],'case.'+supplier.id,supplier.events[0]))
    }
    group.filter(s=>!s.sample).forEach((s,i)=>{
      records.push(entry(supplier,undefined,[s],['order',s.id,i].join('.')))
    })
  }
  return records.sort((a,b)=>b.date.localeCompare(a.date) || Number(!!b.link)-Number(!!a.link))
}

let cache: AtlasItem[] | undefined
export function atlasItems() { return cache ??= buildAtlas() }

export function matchScope(row:AtlasItem, range:AtlasFilter['range']) {
  const isOrderOnly = !row.link && row.orders.length > 0
  const isCase = (!row.link && !!row.incident && !row.orders.length) || (!!row.link && !isSampleLink(row.link)) || isCaseEvent(row.incident)
  switch(range) {
    case 'all': return true
    case 'other': return isOrderOnly
    case 'samples': return !isOrderOnly
    case 'failed': return isSampleLink(row.link)
    case 'cases': return isCase && !isOrderOnly
    case 'linked': return isSampleLink(row.link) && row.orders.length>0
    case 'recent': return isSampleLink(row.link) && row.orders.some(order=>statusAt(order)==='recent')
    case 'labels': return row.labelled
    case 'disposal': return row.link?.origin==='case' || !!row.link?.outcome ||
      !!row.link?.sources.some(s=>/核查处置|核查处置情况|风险控制和处置/.test(s.title)) || isCase
  }
}
// Disclosure years only. Never substitute a publication date for a purchase date.
export const threeYearsFrom = (Number(catalogDate.slice(0,4))-3) + catalogDate.slice(4)
const years = new Set(suppliers.flatMap(s=>s.events.map(e=>e.date.slice(0,4))))
for (const order of supplies) years.add(order.refs[0].date.slice(0,4))
export const mapYears = [...years].filter(y=>/^\d{4}$/.test(y)).sort().reverse()
export function matchRows(records:AtlasItem[],{q,year,category,range,grade,review}:Pick<AtlasFilter,'q'|'year'|'category'|'range'>&{grade?:Grade|'';review?:ReviewFilter}) {
  const terms=q.trim().split(/\s+/).map(normalized).filter(Boolean)
  if (!terms.length && q.trim()) return []
  return records.filter(r=>(!year || (year==='3y' ? r.date>=threeYearsFrom && r.date<=catalogDate : r.date.slice(0,4)===year)) &&
    matchScope(r,range) && matchesGrade(r.link,grade) &&
    (!review || (review==='auto' ? isAutoLink(r.link) : !isAutoLink(r.link))) &&
    (!category || r.category===category) && terms.every(t=>r.terms.includes(t)))
}

export type Counts = { any:number; up:number; buyer:number; store:number }
export type AreaGroup = { key:string; name:string; counts:Counts; items:AtlasItem[] }
const blank = ():Counts => ({any:0,up:0,buyer:0,store:0})
// Group by the geography of the selected role. Two endpoints in one region
// still count once. A provincial address never votes for a particular city.
export function projectRows(records:AtlasItem[], {area,layer,pick}:Pick<AtlasFilter,'area'|'layer'|'pick'>) {
  const parent=splitArea(area)
  const byArea = new Map<string,AreaGroup>()
  const selected = new Set(pick)
  const rows:AtlasItem[]=[]
  const counts=blank()
  let coarser=0
  for (const r of records) {
    const local = r.points.filter(p=>inArea(p.path,area))
    const groupNames = new Set(local.map(p=>p.path[parent.length]).filter(Boolean))
    for (const name of groupNames) {
      const key=branch(area,name)
      if (!byArea.has(name)) byArea.set(name,{name,key,counts:blank(),items:[]})
      const g=byArea.get(name)!
      const types = new Set(local.filter(p=>p.path[parent.length]===name).map(p=>p.role))
      g.counts.any++
      for (const role of types) g.counts[role]++
      if (layer==='any' || types.has(layer)) g.items.push(r)
    }
    const active=selected.size ? local.filter(p=>selected.has(p.path[parent.length])) : local
    if (!active.length) continue
    counts.any++
    const roles=new Set(active.map(p=>p.role))
    for (const role of roles) counts[role]++
    if (layer!=='any' && !roles.has(layer)) continue
    if (!active.some(p=>(layer==='any'||p.role===layer) && p.path.length>parent.length)) coarser++
    rows.push(r)
  }
  return {rows,counts,byArea,coarser}
}

export function orderRows(rows:AtlasItem[], f:AtlasFilter) {
  if (f.sort==='latest') return rows
  if (f.sort==='earliest') return rows.slice().reverse()
  const depth=splitArea(f.area).length
  const priority = new Map(rows.map(r=>{
    const places = new Set(r.points.filter(p=>inArea(p.path,f.area)).map(p=>p.path[depth]).filter(Boolean))
    return [r.id, Number(!!r.link)*100+places.size*10+Number(!!r.orders.length)]
  }))
  return rows.slice().sort((a,b)=>priority.get(b.id)!-priority.get(a.id)!)
}

export function regionOptions(records:AtlasItem[], layer:AtlasFilter['layer'], area:string) {
  const path=splitArea(area)
  const levels: {name:string; options:[string,number][]}[]=[]
  for (let i=0;i<=path.length;i++) {
    const counts=new Map<string,number>()
    const parent=keyOf(path.slice(0,i))
    for (const row of records) {
      const names=new Set(row.points.filter(p=>(layer==='any'||p.role===layer) && inArea(p.path,parent))
        .map(p=>p.path[i]).filter(Boolean))
      for (const name of names) counts.set(name,(counts.get(name)??0)+1)
    }
    if (path[i] && !counts.has(path[i])) counts.set(path[i],0)
    if (counts.size) levels.push({name:path[i]??'',options:[...counts].sort(([a],[b])=>byName(a,b))})
  }
  return levels
}
const areas = () => new Set(atlasItems().flatMap(r=>r.points.flatMap(p=>p.path.map((_,i)=>keyOf(p.path.slice(0,i+1))))))
let known:Set<string>|undefined
export function parseMap(hash='#/map'):AtlasFilter | undefined {
  if (hash!=='#/map' && !hash.startsWith('#/map?')) return
  const p=new URLSearchParams(hash.slice('#/map'.length))
  const allowed=['q','year','area','layer','category','range','row','sort','grade','review']
  if ([...p.keys()].some(k=>k!=='pick' && (!allowed.includes(k) || p.getAll(k).length>1))) return
  const filter:AtlasFilter={...mapDefaults,pick:p.getAll('pick')}
  for (const key of ['q','year','area','layer','category','range','row','sort','grade','review'] as const) {
    if (p.has(key)) Object.assign(filter,{[key]:p.get(key)})
  }
  known ??= areas()
  if (filter.q.length>100 || (filter.year && filter.year!=='3y' && !mapYears.includes(filter.year)) ||
    filter.pick.length!==new Set(filter.pick).size ||
    !['across','latest','earliest'].includes(filter.sort) || !Object.hasOwn(layers,filter.layer) || !Object.hasOwn(ranges,filter.range) ||
    (filter.grade && (!asGrade(filter.grade) || filter.range==='other')) ||
    (filter.review && !reviewFilters.some(o=>o.value===filter.review)) ||
    (filter.category && !categories.includes(filter.category)) || (filter.area && !known.has(filter.area)) ||
    filter.pick.some(x=>!known!.has(branch(filter.area,x))) || (filter.row && !atlasItems().some(r=>r.id===filter.row))) return
  return filter
}
export function mapHash(params:Partial<AtlasFilter>={}) {
  const f={...mapDefaults,...params}
  const p = new URLSearchParams()
  for (const key of ['area','layer','range','category','grade','review','year','q','row','sort'] as const) {
    if (f[key]!==mapDefaults[key]) p.set(key,f[key])
  }
  for (const part of f.pick) p.append('pick',part)
  return '#/map' + (p.size?'?'+p:'')
}
