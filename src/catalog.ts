import { suppliers } from './data/index.ts'
import { byName, defaultRegion, inRegion, placePath, type Region } from './regions.ts'
import type { Category, Incident, Link, Partner, Source, Subject, Supplier } from './data/schema.ts'

export type Side = 'supplier' | 'partner'
export type Focus = { side: Side; id: string; date?: string }
export type Edge = Link & { supplier: Supplier }
export type Outlet = Partner & { incoming: Edge[] }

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
// A path is valid only inside the specific disclosure that lists its participants.
// Do not join paths just because two reports mention the same business.
const related = new Map<string, Set<string>>()
const following = new Map<string, Set<string>>()
for (const supplier of suppliers) {
  for (const link of supplier.links) {
    const path = [supplier.id, ...(link.via ?? []), link.target.id]
    for (const [i, id] of path.entries()) {
      const participants = related.get(id) ?? new Set<string>()
      for (const other of path) if (other !== id) participants.add(other)
      related.set(id, participants)
      if (i > 0 && i < path.length - 1) {
        const recipients = following.get(id) ?? new Set<string>()
        recipients.add(path[i + 1])
        following.set(id, recipients)
      }
    }
  }
}

export const connectedTo = (id: string) => [...related.get(id) ?? []].map(key => entities.get(key)!)
export const nextSteps = (id: string) => [...following.get(id) ?? []].map(key => outlets.get(key)!)

export const reports = suppliers.flatMap(supplier =>
  supplier.events.map(event => ({ event, supplier })),
).sort((a, b) => b.event.date.localeCompare(a.event.date))
export const categories = [...new Set(suppliers.map(s => s.category))]
export const statuses = [...new Set(reports.map(r => r.event.status))]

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
  return value.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\p{P}\p{S}]/gu, '')
}

export function matches(query: string, ...fields: (string | undefined)[]) {
  if (!query.trim()) return true
  const terms = query.trim().split(/\s+/).map(normalized)
  if (terms.length === 1 && !terms[0]) return false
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
  return [s.id, [...searchTerms({ ...s, keywords: [] }), s.category, ...shared]]
}))
const eventFields = (e: Incident) => [e.title, e.status, e.date]
export const edgeFields = (edge: Link) => [
  ...searchTerms(edge.target), edge.target.kind, edge.item, edge.period, edge.evidence,
  edge.sampleId, edge.locator, edge.mark, edge.test, hasTrade(edge) ? '购销记录 采购记录 进货记录' : '',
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
const supplierAreas = geography(suppliers)
export function regionFromQuery(text: string): Region | undefined {
  const q = text.trim()
  const partner = merchantAreas.get(q)
  const matches = partner ?? supplierAreas.get(q)
  if (matches?.size === 1) return { key: [...matches][0], scope: partner ? 'partner' : 'supplier' }
}

export function recommendedSide(query: string): Side {
  const area = regionFromQuery(query)
  if (area) return area.scope
  if (/购销|采购|进货/.test(query)) return 'partner'
  if (!query.trim() || suppliers.some(s => matches(query, ...namesOf(s)))) return 'supplier'
  if (/^[a-z]{1,6}[\d-]{5,}/i.test(query.trim())) return 'partner'
  if ([...outlets.values()].some(p => matches(query, ...searchTerms(p), p.kind))) return 'partner'
  return 'supplier'
}

export type Sort = 'curated' | 'latest' | 'earliest' | 'links' | 'name' | 'records' | 'area'
export type Mode = 'cards' | 'list'

export const kinds = [
  { value: '', label: '全部类型' },
  { value: 'stores', label: '门店与摊位' },
  { value: 'shops', label: '小店与摊位' },
  { value: 'fresh', label: '生鲜零售' },
  { value: 'local', label: '零售小店' },
  { value: 'restaurants', label: '餐饮门店' },
  { value: 'supermarkets', label: '商超零售' },
  { value: 'online', label: '网店与平台' },
  { value: 'brands', label: '餐饮及食品品牌' },
  { value: 'business', label: '企业与批发市场' },
] as const
export const proofs = [
  { value: '', label: '全部依据' },
  { value: 'trade', label: '购销记录' },
  { value: 'supply', label: '供货与代工' },
  { value: 'failed', label: '抽检不合格' },
  { value: 'passed', label: '抽检合格' },
  { value: 'ended', label: '终止合作' },
  { value: 'indirect', label: '间接供货' },
] as const
export type Kind = typeof kinds[number]['value']
export type Proof = typeof proofs[number]['value']
export type Refinements = { region: Region; kind: Kind; proof: Proof }
export const noFilters: Refinements = { region: defaultRegion, kind: '', proof: '' }

const groups: Record<Partner['kind'], Exclude<Kind, '' | 'stores' | 'shops'>> = {
  '餐饮品牌': 'brands', '食品品牌': 'brands', '食品企业': 'business', '商贸企业': 'business',
  '批发市场': 'business', '市场摊位': 'fresh', '生鲜门店': 'fresh', '零售小店': 'local',
  '餐饮门店': 'restaurants', '商超零售': 'supermarkets', '网店': 'online',
}

export function matchesKind(p: Partner, kind: Kind) {
  if (!kind) return true
  const group = groups[p.kind]
  if (kind === 'shops') return !!p.place && (group === 'fresh' || group === 'local')
  if (kind === 'stores') return !!p.place && ['restaurants','fresh','local','supermarkets'].includes(group)
  return group === kind
}

export function hasTrade(l: Link) {
  return !!l.purchase || l.evidence === '交易记录' || l.evidence === '购销记录'
}

export function matchesProof(l: Link, proof: Proof) {
  switch (proof) {
    case '': return true
    case 'trade': return hasTrade(l)
    case 'failed': return l.evidence === '抽检不合格' || l.test === '抽检不合格'
    case 'passed': return l.evidence === '抽检合格' || l.test === '抽检合格'
    case 'supply': return ['曾经供货', '间接供货', '终止合作', '委托生产', '前期加工', '销往市场'].includes(l.evidence)
    case 'ended': return l.evidence === '终止合作'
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
export const pairCount = suppliers.reduce((n, supplier) => n + byMerchant(supplier.links).length, 0)

for (const outlet of outlets.values()) outlet.incoming.sort(newestRecord)

export function byPlace(a: Subject, b: Subject) {
  const loc = (s: Subject) => placePath(s.place).join('/')
  return Number(!a.place) - Number(!b.place) || byName(loc(a), loc(b)) || byName(a.name, b.name)
}

export function searchCatalog(query: string, category: Category | '', sort: Sort, filters: Refinements = noFilters) {
  const { kind, proof } = filters
  const geographic = !filters.region.key && regionFromQuery(query)
  const region = geographic || filters.region
  if (geographic) query = ''
  const partnerRegion = region.scope === 'partner' ? region.key : ''
  const requireLink = !!(partnerRegion || kind || proof)
  const direction = sort === 'earliest' ? -1 : 1
  const found = suppliers
    .filter(s => (!category || s.category === category) &&
      (region.scope !== 'supplier' || inRegion(s.place, region.key)))
    .map(s => {
      const fields = supplierFields(s)
      const direct = matches(query, ...fields)
      const edgeBase = sharedFields.get(s.id)!
      const allRows = !query.trim() || matches(query, ...edgeBase)
      const links = s.links.filter(l => {
        if (!matchesKind(l.target, kind) || !matchesProof(l, proof) || !inRegion(l.target.place, partnerRegion)) return false
        if (allRows) return true
        const associated = incidentFor(s, l)
        return matches(query, ...edgeBase, ...edgeFields(l), ...(associated ? eventFields(associated) : []))
      })
      const events = s.events.filter(e => matches(query, ...fields, ...eventFields(e)))
      const linked = s.events.filter(e => links.some(l => l.eventDate === e.date))
      // Filtering to a particular local sample should open that event, not a later unrelated one.
      const candidates = linked.length && (!events.length || (requireLink && direct)) ? linked : events
      const event = (sort === 'earliest' ? candidates.at(-1) : candidates[0]) ?? s.events[0]
      const visible = links.length > 0 || (!requireLink && events.length > 0)
      const count = byMerchant(links).length
      return { supplier: s, links, direct, event, count, visible }
    })
    .filter(row => row.visible)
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
  for (const { supplier, links } of found) {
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
  if (link.eventDate) return supplier.events.find(e => e.date === link.eventDate)
  // Older reports about confirmed brand relationships do not all have eventDate.
  if (supplier.events.length === 1 && link.evidence !== '抽检合格' && link.test !== '抽检合格' &&
    supplier.events[0].status !== '抽检不合格') {
    return supplier.events[0]
  }
}

export function findReports(query: string, status: string, year = '', category = '') {
  // Only relate a particular event to a merchant when the disclosure establishes the link.
  return reports.filter(({ supplier, event }) => {
    if ((status && status !== event.status) || (year && !event.date.startsWith(year)) ||
        (category && supplier.category !== category)) return false
    const fields = [...supplierFields(supplier), ...eventFields(event)]
    return matches(query, ...fields) || supplier.links.some(link =>
      incidentFor(supplier, link) === event &&
        matches(query, ...fields, ...edgeFields(link)))
  })
}

export function subjectFocus(id: string): Focus {
  return { id, side: index.has(id) ? 'supplier' : 'partner' }
}

export function subjectType(id: string): string {
  return index.has(id) ? '供应商' : outlets.get(id)?.kind ?? '手动添加'
}

export const dotDate = (date: string) => date.replaceAll('-', '.')
