import { supplies as original, reviews as originalReviews } from './legacy.ts'
import { additionalSupplies, additionalReviews } from '../national.ts'
import { suppliers } from '../index.ts'

export const supplies = [...original, ...additionalSupplies]

const byId = new Map([...originalReviews, ...additionalReviews].map(r => [r.id, r]))
export const reviews = suppliers
  .filter(s => !s.retailOnly)
  .map(s => byId.get(s.id) ?? {
    id: s.id,
    summary: s.events[0].summary.slice(0, 120),
    urls: [...new Set(s.events.flatMap(e => e.sources.map(src => src.url)))],
  })
