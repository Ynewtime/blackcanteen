import type { TraceMode } from './tracing.ts'
import { retiredIds, suppliers } from './data/index.ts'
import { byName, defaultRegion, inRegion, placePath, type Region } from './regions.ts'
import { isAutoLink, isCaseEvent, isSampleLink, type Category, type Incident, type Link, type Partner, type Source, type Subject, type Supplier } from './data/schema.ts'

import { assessment, matchesGrade } from './health/impact.ts'
import type { Grade } from './health/profiles.ts'

export type Side = 'supplier' | 'partner'
export type Focus = { side: Side; id: string; date?: string; sample?: string }
export type Edge = Link & { supplier: Supplier }
export type Outlet = Partner & { incoming: Edge[] }

export const upstreamSuppliers = suppliers.filter(s => !s.retailOnly)
export const index = new Map(suppliers.map(s => [s.id, s]))
export const outlets = new Map<string, Outlet>()
for (const supplier of suppliers) {
  for (const link of supplier.links) {
    const { target } = link
    let partner = outlets.get(target.id)
    if (!partner) {
      partner = { ...target, incoming: [] }
      outlets.set(target.id, partner)
    }
    partner.incoming.push({ supplier, ...link })
  }
}

export const entities = new Map<string, Subject>([...outlets, ...index])
// Warnings refer only to the two parties on an actual failed sample.
const related = new Map<string, Set<string>>()
for (const supplier of suppliers) {
  for (const { target } of supplier.links) {
    for (const [a,b] of [[supplier.id, target.id], [target.id, supplier.id]]) {
      const others = related.get(a) ?? new Set<string>()
      others.add(b)
      related.set(a, others)
    }
  }
}
export const connectedTo = (id: string) => [...related.get(id) ?? []].map(key => entities.get(key)!)
export const isRetired = (id: string) => retiredIds.includes(id)

export const reports = suppliers.flatMap(supplier =>
  supplier.events.map(event => ({ event, supplier })),
).sort((a, b) => b.event.date.localeCompare(a.event.date))
export const categories = [...new Set(suppliers.flatMap(s=>[s.category,...s.links.map(l=>l.category ?? s.category)]))]
export function incidentStatus(supplier:Supplier, event:Incident) {
  if (event.status==='挂牌督办') return '挂牌督办'
  if (event.status==='调查中') return '通报时在调查'
  if (event.status!=='已处罚') return event.status
  return supplier.links.some(l=>l.eventDate===event.date && l.origin==='case') ? '已处罚受检方' : '已处罚上游'
}

export const statuses = [...new Set(reports.map(r => r.event.status))].filter(status => status !== '抽检不合格')

export function distinct(sources: Source[]) {
  // One publication may contain several cited PDF pages. Keep exact anchors on records.
  const byDocument = new Map<string, Source>()
  for (const ref of sources) {
    const key = ref.url.split('#')[0]
    if (!byDocument.has(key)) byDocument.set(key, ref)
  }
  return [...byDocument.values()]
}
export const sourcesOf = (s: Supplier) =>
  distinct([...s.events, ...s.links].flatMap(entry => entry.sources))

export function normalized(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

export function matches(query: string, ...fields: (string | undefined)[]) {
  if (!query.trim()) return true
  const terms = query.trim().split(/\s+/).map(normalized).filter(Boolean)
  if (!terms.length) return false
  const haystack = fields.map(field => normalized(field || ''))
  return terms.every(term => term && haystack.some(field => field.includes(term)))
}

export function namesOf(subject: Subject) {
  return [subject.name, subject.fullName, ...subject.aliases || []]
}

export function searchTerms(subject: Subject) {
  const names = [...namesOf(subject), ...subject.keywords ?? []]
  const location = subject.place
  if (!location) return names
  const levels = placePath(location)
  return [...names, ...levels, levels.join(''), location.city && !location.city.endsWith('市') ? location.city + '市' : '', location.site]
}

const supplierFields = (s: Supplier) => [...searchTerms(s), s.food, s.category]
// A product or mark found on a specific row should not make unrelated rows
// match just because that product also appears in the supplier's summary.
const sharedFields = new Map(suppliers.map(s => {
  const products = s.links.flatMap(l => [l.item, l.mark])
  const labels = [s.food, ...s.keywords ?? []].flatMap(value => value.split('、'))
  const shared = labels.filter(label => !matches(label, ...products))
  return [s.id, [...searchTerms({ ...s, keywords: [] }), s.links.some(l=>l.category && l.category!==s.category) ? undefined : s.category, ...shared]]
}))
const eventFields = (e: Incident, link?: Link) => [
  link?.finding ?? e.title,
  ...(isSampleLink(link) ? [e.status, e.date, '抽检不合格'] : [e.title, e.summary, e.status, e.date, '涉案通报 风险线索']),
]
export const edgeFields = (edge: Link) => [
  ...searchTerms(edge.target), edge.target.kind, edge.item, edge.period, edge.evidence,
  ...(isSampleLink(edge) ? assessment(edge).terms : []),
  edge.sampleId, edge.locator, edge.mark, edge.finding, edge.issue, edge.category, edge.outcome, edge.test,
  hasTrade(edge) ? '购销记录 采购记录 进货记录' : '',
  isAutoLink(edge) ? '自动采集 机采待核 待复核' : '人工复核 已核实',
]

// A standalone place means "near here". Do not make a city name inside a
// supplier's registered name return recipients on the other side of the country.
function geography(input: Iterable<Subject>) {
  const keys = new Map<string, Set<string>>()
  for (const subject of input) {
    const p = subject.place
    if (!p) continue
    const path = placePath(p)
    for (const [i, name] of path.entries()) {
      const key = path.slice(0, i + 1).join('/')
      const municipality = p.province === p.city
      const suffix = name === p.city ? (name.endsWith('市') || name === '凉山' ? '' : '市') : i === 0 ? '省' : ''
      const short = name.replace(/[市区县]$/, '')
      const prefix = p.province + (municipality ? '市' : '省')
      const city = p.city && !municipality ? (p.city.endsWith('市') ? p.city : p.city === '凉山' ? '凉山彝族自治州' : p.city + '市') : ''
      const forms = [name, name + suffix, path.slice(0, i + 1).join('')]
      if (short.length > 1 && short !== p.province) forms.push(short)
      if (name === p.city) forms.push(prefix + city, p.province + city)
      if (name === p.district) forms.push(prefix + city + name, (city || prefix) + name, p.city + name)
      for (const form of forms) {
        if (!keys.has(form)) keys.set(form, new Set())
        keys.get(form)!.add(key)
      }
    }
  }
  return keys
}
const merchantAreas = geography(outlets.values())
const supplierAreas = geography(upstreamSuppliers)
export function regionFromQuery(text: string): Region | undefined {
  const q = text.trim().replace(/\s*[·•/]\s*/gu,'')
  const partner = merchantAreas.get(q)
  const matches = partner ?? supplierAreas.get(q)
  if (matches?.size === 1) return { key: [...matches][0], scope: partner ? 'partner' : 'supplier' }
}

export function recommendedSide(query: string): Side {
  const area = regionFromQuery(query)
  if (area) return area.scope
  if (/购销|采购|进货/.test(query)) return 'partner'
  if (!query.trim() || upstreamSuppliers.some(s => matches(query, ...namesOf(s)))) return 'supplier'
  if (/^[a-z]{1,6}[\d-]{5,}/i.test(query.trim())) return 'partner'
  if ([...outlets.values()].some(p => matches(query, ...searchTerms(p), p.kind))) return 'partner'
  return 'supplier'
}

export type Sort = 'curated' | 'latest' | 'earliest' | 'links' | 'name' | 'records' | 'area'
export type Mode = 'cards' | 'list' | TraceMode

export const kinds = [
  { value: '', label: '全部类型' },
  { value: 'stores', label: '门店与摊位' },
  { value: 'shops', label: '小店与摊位' },
  { value: 'fresh', label: '生鲜零售' },
  { value: 'local', label: '零售小店' },
  { value: 'restaurants', label: '餐饮企业与门店' },
  { value: 'supermarkets', label: '商超零售' },
  { value: 'online', label: '网店与平台' },
  { value: 'business', label: '商贸企业' },
] as const
export const proofs = [
  { value: '', label: '全部依据' },
  { value: 'trade', label: '购销记录' },
  { value: 'sampling', label: '仅有抽检记录' },
  { value: 'indirect', label: '间接供货' },
] as const
export const recordScopes = [
  { value: '', label: '全部风险记录' },
  { value: 'sampling', label: '抽检不合格' },
  { value: 'cases', label: '涉案督办与查处' },
  { value: 'suspected', label: '风险往来线索' },
] as const
export const reviewFilters = [
  { value: '', label: '全部核对状态' },
  { value: 'verified', label: '已人工复核' },
  { value: 'auto', label: '待人工复核' },
] as const
export type Kind = typeof kinds[number]['value']
export type Proof = typeof proofs[number]['value']
export type RecordScope = typeof recordScopes[number]['value']
export type ReviewFilter = typeof reviewFilters[number]['value']
export type Refinements = {
  region: Region; kind: Kind; proof: Proof; grade?: Grade | ''
  record?: RecordScope; review?: ReviewFilter
}
export const noFilters: Refinements = { region: defaultRegion, kind: '', proof: '', record: '', review: '' }

const groups: Partial<Record<Partner['kind'], Exclude<Kind, '' | 'stores' | 'shops'>>> = {
  '食品企业': 'business', '商贸企业': 'business',
  '批发市场': 'business', '市场摊位': 'fresh', '生鲜门店': 'fresh', '零售小店': 'local',
  '餐饮企业': 'restaurants', '餐饮门店': 'restaurants', '商超零售': 'supermarkets', '网店': 'online',
}

export function matchesKind(p: Partner, kind: Kind) {
  if (!kind) return true
  const group = groups[p.kind]
  if (!group) return false
  if (kind === 'shops') return !!p.place && (group === 'fresh' || group === 'local')
  if (kind === 'stores') return !!p.place && p.kind !== '餐饮企业' && ['restaurants','fresh','local','supermarkets'].includes(group)
  return group === kind
}

export function hasTrade(l: Link) {
  return !!l.purchase || l.evidence === '交易记录' || l.evidence === '购销记录'
}

export function matchesProof(l: Link, proof: Proof) {
  switch (proof) {
    case '': return true
    case 'trade': return hasTrade(l)
    case 'sampling': return !hasTrade(l)
    case 'indirect': return !!l.via?.length || l.evidence === '间接供货'
  }
}

export const recordDate = (l: Link) => l.through ?? l.period.match(/^\d{4}\.\d{2}(?:\.\d{2})?/)?.[0].replaceAll('.', '-') ?? ''

export function groupBy<T>(records: T[], key: (entry: T) => string) {
  const map = new Map<string, T[]>()
  for (const record of records) {
    const k = key(record)
    if (map.has(k)) map.get(k)!.push(record)
    else map.set(k, [record])
  }
  return [...map.values()]
}

export const byMerchant = <T extends Link>(records: T[]) => groupBy(records, r => r.target.id)
export const bySupplier = (records: Edge[]) => groupBy(records, r => r.supplier.id)
export const newestRecord = (a: Link, b: Link) => recordDate(b).localeCompare(recordDate(a))
export const recordCount = suppliers.reduce((n, supplier) => n + supplier.links.length, 0)
export const sampleRecordCount = suppliers.reduce((n, supplier) => n + supplier.links.filter(isSampleLink).length, 0)
export const caseEventCount = reports.filter(r => isCaseEvent(r.event)).length
export const autoRecordCount = suppliers.reduce((n, supplier) => n + supplier.links.filter(isAutoLink).length, 0)
export const pairCount = suppliers.reduce((n, supplier) => n + byMerchant(supplier.links).length, 0)

for (const outlet of outlets.values()) outlet.incoming.sort(newestRecord)

export function byPlace(a: Subject, b: Subject) {
  const loc = (s: Subject) => placePath(s.place).join('/')
  return Number(!a.place) - Number(!b.place) || byName(loc(a), loc(b)) || byName(a.name, b.name)
}

function matchesReview(l: Link | undefined, review?: ReviewFilter) {
  if (!review) return true
  const isAuto = isAutoLink(l)
  return review === 'auto' ? isAuto : !isAuto
}

function matchesRecordScope(s: Supplier, l: Link | undefined, scope?: RecordScope) {
  if (!scope) return true
  if (scope === 'sampling') return isSampleLink(l)
  if (scope === 'suspected') return !!l && !isSampleLink(l)
  if (scope === 'cases') {
    const ev = l ? incidentFor(s, l) : s.events[0]
    return isCaseEvent(ev)
  }
  return true
}

export function searchCatalog(query: string, category: Category | '', sort: Sort, filters: Refinements = noFilters) {
  const { kind, proof, grade, record, review } = filters
  const geographic = !filters.region.key && regionFromQuery(query)
  const region = geographic || filters.region
  if (geographic) query = ''
  const partnerRegion = region.scope === 'partner' ? region.key : ''
  const direction = sort === 'earliest' ? -1 : 1
  const allMatched = suppliers
    .filter(s => (!category || s.category === category || s.links.some(l=>(l.category ?? s.category)===category)) &&
      (region.scope !== 'supplier' || inRegion(s.place, region.key)))
    .map(s => {
      const fields = [...supplierFields(s), ...s.events.flatMap(e => [e.title, e.summary, e.status])]
      const direct = matches(query, ...fields)
      const edgeBase = sharedFields.get(s.id)!
      const allRows = !query.trim() || matches(query, ...edgeBase)
      const links = s.links.filter(l => {
        if (!matchesRecordScope(s, l, record) || !matchesReview(l, review)) return false
        if (!matchesGrade(l,grade) || (category && (l.category ?? s.category)!==category)) return false
        if (!matchesKind(l.target, kind) || !matchesProof(l, proof) || !inRegion(l.target.place, partnerRegion)) return false
        if (allRows) return true
        const associated = incidentFor(s, l)
        return matches(query, ...edgeBase, ...edgeFields(l), ...(associated ? eventFields(associated, l) : []))
      })
      links.sort((a,b)=>direction*((b.eventDate??'').localeCompare(a.eventDate??'') || newestRecord(a,b)))
      const standaloneCase = !links.length && !s.retailOnly && s.events.some(isCaseEvent) &&
        (!record || record === 'cases') && review !== 'auto' && !grade && !kind && !proof && !partnerRegion &&
        (!category || s.category === category) &&
        (!query.trim() || direct || s.events.some(e => matches(query, ...edgeBase, ...eventFields(e))))
      const event = links.length ? incidentFor(s,links[0]) ?? s.events[0] : s.events[0]
      const count = byMerchant(links).length
      return { supplier: s, links, direct, event, count, standaloneCase }
    })
    .filter(row => row.links.length > 0 || row.standaloneCase)

  const found = allMatched.filter(row => !row.supplier.retailOnly)
  found.sort((a, b) => {
    if (sort === 'curated') return Number(b.direct) - Number(a.direct)
    const name = byName(a.supplier.name, b.supplier.name)
    if (sort === 'name') return name
    if (sort === 'area') return byPlace(a.supplier, b.supplier)
    if (sort === 'records' && a.links.length !== b.links.length) return b.links.length - a.links.length
    const date = direction * b.event.date.localeCompare(a.event.date)
    const count = b.count - a.count
    return (sort === 'links' ? count || date : date || count) || name
  })
  const matched = new Map<string, Outlet>()
  for (const { supplier, links } of allMatched) {
    for (const link of links) {
      const { target } = link
      const row = matched.get(target.id) ?? { ...target, incoming: [] }
      row.incoming.push({ ...link, supplier })
      matched.set(target.id, row)
    }
  }
  const partners = [...matched.values()]
  for (const p of partners) p.incoming.sort((a, b) => direction * newestRecord(a, b))
  if (sort !== 'curated') partners.sort((a, b) => {
    const name = byName(a.name, b.name)
    if (sort === 'name') return name
    if (sort === 'area') return byPlace(a, b)
    if (sort === 'records' && a.incoming.length !== b.incoming.length) return b.incoming.length - a.incoming.length
    const date = direction * newestRecord(a.incoming[0], b.incoming[0])
    const count = bySupplier(b.incoming).length - bySupplier(a.incoming).length
    return (sort === 'links' ? count || date : date || count) || name
  })
  return { found, partners }
}

export function incidentFor(supplier: Supplier, link: Link) {
  return supplier.events.find(e => e.date === link.eventDate)
}

export function findReports(query: string, status: string, year = '', category = '', grade:Grade|''='', review:ReviewFilter='') {
  // Only the matching samples may supply the findings, even when the notice
  // contains several shops, foods or test results for one business on one day.
  return reports.flatMap(({ supplier, event }) => {
    if ((status && status !== event.status) || (year && !event.date.startsWith(year))) return []
    const lot = supplier.links.filter(l=>incidentFor(supplier,l)===event)
    if (!lot.length && isCaseEvent(event)) {
      if (grade || review === 'auto' || (category && supplier.category !== category)) return []
      const hit = !query.trim() || matches(query, ...supplierFields(supplier), ...eventFields(event))
      return hit ? [{ supplier, event, matched: [] as Link[], total: 0 }] : []
    }
    const matched = lot.filter(l=>matchesGrade(l,grade) && matchesReview(l, review) &&
      (!category || (l.category??supplier.category)===category) &&
      matches(query,...sharedFields.get(supplier.id)!, ...eventFields(event,l),...edgeFields(l)))
    return matched.length ? [{supplier,event,matched,total:lot.length}] : []
  })
}

export function subjectFocus(id: string): Focus {
  return { id, side: index.has(id) ? 'supplier' : 'partner' }
}

export function subjectType(id: string): string {
  if (isRetired(id)) return '旧版个人标记'
  return index.has(id) ? '供应商' : outlets.get(id)?.kind ?? '手动添加'
}

export const dotDate = (date: string) => date.replaceAll('-', '.')
