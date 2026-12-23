import { atlasItems } from '../../src/atlas.ts'
import { reviewedOn } from '../../src/data/index.ts'
import { isSampleLink } from '../../src/data/schema.ts'
import { assessment } from '../../src/health/impact.ts'
import { grades } from '../../src/health/profiles.ts'
import { excess } from '../../src/health/assays.ts'

// This read-only projection covers both the original catalogue and national.json.
// Never match a downstream contact to a sample by company or publication date alone.
export function snapshot() {
  const samples = atlasItems().flatMap(({ id, link, supplier }) => {
    if (!link || !isSampleLink(link)) return []
    const { primary, items } = assessment(link)
    return [{
      id, sample: link.sampleId || '', item: link.item, merchant: link.target.fullName || link.target.name,
      upstream: supplier.fullName || supplier.name, period: link.period, date: link.eventDate,
      source: link.sources[0].url, links: link.sources.map(s => s.url), locator: link.locator || '',
      grade: grades[primary.grade],
      reviewStatus: link.reviewStatus ?? 'verified',
      items: items.map(i => ({ assay: i.assay, grade: grades[i.grade] })),
    }]
  })
  return { reviewedOn, samples }
}

export function audit(data = snapshot()) {
  const rows = data.samples.flatMap(s => s.items.map(({ assay, grade }) => ({
    id: s.id, item: s.item, project: assay[0], reading: assay[1] || '', standard: assay[2] || '',
    claim: assay[3] || '', grade, sampleGrade: s.grade, ...excess(assay),
    source: s.source, locator: s.locator,
  })))
  const matched = rows.filter(r => r.ratio)
  const distinct = (rs: typeof rows) => new Set(rs.map(r => r.id)).size
  return {
    summary: {
      reviewedOn: data.reviewedOn,
      samples: data.samples.length, items: rows.length,
      reported: rows.filter(r => r.reading).length,
      comparableItems: matched.length, comparableSamples: distinct(matched),
      missing: rows.filter(r => !r.reading).length,
    },
    rows,
  }
}
