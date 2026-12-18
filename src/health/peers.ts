import { atlasItems } from '../atlas.ts'
import { assaysFor, excess, type Assay } from './assays.ts'
import type { Sample } from './registry.ts'

type Peer = {
  sample: Sample
  reading: string
  amount: number
  multiple: string
}

// No fuzzy matches, unit conversions, brand grouping or cross-project ranking.
// Build on demand, after opening a result with a comparable numeric upper limit.
const groupKey = (sample: Sample, assay: Assay) => JSON.stringify([
  sample.category, sample.link.item, assay[0], assay[2]?.replaceAll('µ', 'μ'),
])
let index: Map<string, readonly Peer[]> | undefined
function groups() {
  if (index) return index
  const matches = new Map<string, Peer[]>()
  for (const sample of atlasItems()) {
    if (!sample.link) continue
    for (const assay of assaysFor(sample.link)) {
      const { multiple } = excess(assay)
      if (!multiple || !assay[1]) continue
      const key = groupKey(sample as Sample, assay)
      const rows = matches.get(key) ?? []
      rows.push({
        sample: sample as Sample, reading: assay[1], amount: Number.parseFloat(assay[1]), multiple,
      })
      matches.set(key, rows)
    }
  }
  index = new Map()
  for (const [key, rows] of matches) {
    if (rows.length < 2 || new Set(rows.map(r => r.sample.id)).size !== rows.length) continue
    index.set(key, rows.sort((a,b) => a.amount - b.amount || b.sample.date.localeCompare(a.sample.date)))
  }
  return index
}

export function peersFor(sample: Sample, assay: Assay): readonly Peer[] {
  const rows = groups().get(groupKey(sample, assay))
  return rows?.some(r => r.sample.id === sample.id && r.reading === assay[1]) ? rows : []
}
