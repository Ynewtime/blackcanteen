import { suppliers } from './data/index.ts'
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
  return [...new Map(sources.map(r => [r.url, r])).values()]
}
export const sourcesOf = (s: Supplier) =>
  distinct([...s.events, ...s.links].flatMap(entry => entry.sources))

export function normalized(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\p{P}\p{S}]/gu, '')
}

export function matches(query: string, ...fields: (string | undefined)[]) {
  const terms = query.trim().split(/\s+/).map(normalized)
  if (terms.length === 1 && !terms[0]) return !query.trim()
  const haystack = fields.map(field => normalized(field || ''))
  return terms.every(term => term && haystack.some(field => field.includes(term)))
}

export function namesOf(subject: Subject) {
  return [subject.name, subject.fullName, ...subject.aliases || []]
}

export function searchTerms(subject: Subject) {
  return [...namesOf(subject), ...subject.keywords ?? []]
}

const supplierFields = (s: Supplier) => [...searchTerms(s), s.food, s.area, s.category]
const eventFields = (e: Incident) => [e.title, e.status, e.date]
const edgeFields = (edge: Link) => [
  ...searchTerms(edge.target), edge.target.kind, edge.item, edge.period, edge.evidence,
]

export function recommendedSide(query: string): Side {
  if (query.trim() && !suppliers.some(s => matches(query, ...namesOf(s))) &&
      [...outlets.values()].some(p => matches(query, ...searchTerms(p), p.kind))) return 'partner'
  return 'supplier'
}

export type Sort = 'curated' | 'latest' | 'earliest' | 'links'
export type Mode = 'cards' | 'list'

export function searchCatalog(query: string, category: Category | '', sort: Sort) {
  const found = suppliers
    .filter(s => !category || s.category === category)
    .map(s => {
      const fields = supplierFields(s)
      const direct = matches(query, ...fields)
      const matchedEvent = s.events.find(e => matches(query, ...fields, ...eventFields(e)))
      const links = s.links.filter(l => {
        const associated = s.events.find(e => e.date === l.eventDate)
        return matches(query, ...fields, ...edgeFields(l), ...(associated ? eventFields(associated) : []))
      })
      const linkedEvent = s.events.find(e => links.some(l => l.eventDate === e.date))
      const event = matchedEvent ?? linkedEvent ?? s.events[0]
      return { supplier: s, links, direct, matchedEvent, event }
    })
    .filter(row => row.links.length || row.matchedEvent)
  if (sort === 'curated') {
    found.sort((a,b) => Number(b.direct) - Number(a.direct))
  } else if (sort === 'links') {
    found.sort((a,b) => b.supplier.links.length - a.supplier.links.length)
  } else {
    const direction = sort === 'latest' ? -1 : 1
    found.sort((a,b) => direction * a.event.date.localeCompare(b.event.date))
  }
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
  if (sort === 'links') partners.sort((a,b) => b.incoming.length - a.incoming.length)
  return { found, partners }
}

export function findReports(query: string, status: string) {
  // A narrative may mention another company in order to distinguish it from the supplier.
  // Match the structured fields only, and never combine names from separate relationships.
  return reports.filter(({ supplier, event }) => {
    if (status && status !== event.status) return false
    const fields = [...supplierFields(supplier), ...eventFields(event)]
    return matches(query, ...fields) || supplier.links.some(link =>
      (link.eventDate === event.date || (!link.eventDate && event === supplier.events[0])) &&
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
