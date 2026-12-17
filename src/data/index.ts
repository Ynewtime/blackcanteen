import { sourceSuppliers } from './source.ts'
import type { Supplier, Subject, Link } from './schema.ts'

export { reviewedOn } from './source.ts'

// A purchase, a penalty or a failure elsewhere in the supply chain cannot
// establish the result for this sample. Exclude conflicts as well.
function inspected(link: Link) {
  if (link.test === '抽检合格' || link.evidence === '抽检合格') return false
  return link.test === '抽检不合格' || link.evidence === '抽检不合格'
}

const previous = new Set<string>()
const current = new Set<string>()
export const intermediaries: Record<string, Pick<Subject, 'name' | 'fullName'>> = {}
export const suppliers: Supplier[] = []

for (const source of sourceSuppliers) {
  previous.add(source.id)
  for (const l of source.links) previous.add(l.target.id)
  const links = source.links.filter(inspected)
  if (!links.length) continue
  const dates = new Set(links.map(l => l.eventDate))
  const [first, ...rest] = source.events.filter(e => dates.has(e.date))
  if (!first || dates.size !== rest.length + 1) throw Error('缺少对应的抽检通报 ' + source.id)
  current.add(source.id)
  for (const row of links) {
    current.add(row.target.id)
    // Only keep route labels. An intermediary has no test result of its own here.
    for (const id of row.via ?? []) {
      const step = source.links.find(l => l.target.id === id && l.eventDate === row.eventDate)
      if (!step) throw Error('缺少同一通报中的中间环节 ' + id)
      const { name, fullName } = step.target
      intermediaries[id] = { name, fullName }
    }
  }
  suppliers.push({ ...source, events: [first, ...rest], links })
}

// Keep only these IDs for old private backups. Names and notes stay local.
export const retiredIds = [...previous].filter(id => !current.has(id))
