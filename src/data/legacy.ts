import { sourceSuppliers } from './source.ts'
import { isCaseEvent, isSampleLink, type Supplier, type Subject, type Link } from './schema.ts'

export { reviewedOn } from './source.ts'

// Never admit explicit passing samples into the risk catalogue.
// Broaden beyond strict failed-sample rows to include official investigations,
// regulatory penalties, court judgments and documented risk trade leads, while
// keeping each link's exact evidence type distinct from '抽检不合格'.
function isRiskLink(link: Link) {
  if (link.test === '抽检合格' || link.evidence === '抽检合格') return false
  return true
}

const previous = new Set<string>()
const current = new Set<string>()
export const intermediaries: Record<string, Pick<Subject, 'name' | 'fullName'>> = {}
export const suppliers: Supplier[] = []

for (const source of sourceSuppliers) {
  previous.add(source.id)
  for (const l of source.links) previous.add(l.target.id)

  const defaultDate = source.events[0]?.date
  const viaIds = new Set(source.links.flatMap(l => l.via ?? []))

  // Keep every risk link, skipping pure intermediary rows that are already
  // represented in another link's `via` path on the same supplier.
  const rawLinks = source.links.filter(l => {
    if (!isRiskLink(l)) return false
    if (!isSampleLink(l) && viaIds.has(l.target.id)) return false
    return true
  })

  const links = rawLinks.map(l => (l.eventDate ? l : { ...l, eventDate: defaultDate }))
  const linkDates = new Set(links.map(l => l.eventDate).filter(Boolean))
  const keptEvents = source.events.filter(e => linkDates.has(e.date) || isCaseEvent(e))
  if (!keptEvents.length) continue

  const [first, ...rest] = keptEvents
  current.add(source.id)
  for (const row of links) {
    current.add(row.target.id)
    for (const id of row.via ?? []) {
      const step = source.links.find(l => l.target.id === id && (!l.eventDate || l.eventDate === row.eventDate))
      if (!step) throw Error('缺少同一通报中的中间环节 ' + id)
      const { name, fullName } = step.target
      intermediaries[id] = { name, fullName }
    }
  }
  suppliers.push({ ...source, events: [first, ...rest], links })
}

// Keep only these IDs for old private backups (e.g. passing-only shops).
export const retiredIds = [...previous].filter(id => !current.has(id))
