import { suppliers as base, intermediaries as via, retiredIds as retired } from './legacy.ts'
import { additionalSuppliers, additionalIntermediaries } from './national.ts'
import meta from './meta.json' with { type: 'json' }
import type { Supplier } from './schema.ts'

export type SyncMeta = {
  reviewedOn: string
  autoSyncedOn: string
  autoSyncedAt: string
  autoCount: number
  pendingManualCount: number
  feedsRead: number
  feedsTotal: number
  noticesRead: number
  lastAddedCount: number
  lastRunUrl: string
}

export const syncMeta: SyncMeta = meta
export const reviewedOn = meta.reviewedOn
export const autoSyncedOn = meta.autoSyncedOn
export const catalogDate = autoSyncedOn >= reviewedOn ? autoSyncedOn : reviewedOn

// Merge any auto-ingested supplier sharing an exact legal fullName with a curated supplier
// so duplicate upstream entities can never break catalog invariants.
const merged: Supplier[] = base.map(s => ({ ...s, events: [...s.events] as Supplier['events'], links: [...s.links] }))
const byLegal = new Map(merged.map(s => [s.fullName, s]))
for (const add of additionalSuppliers) {
  const existing = byLegal.get(add.fullName)
  if (existing) {
    if (existing.retailOnly && !add.retailOnly) delete existing.retailOnly
    if (existing.selfProduced && !add.selfProduced) delete existing.selfProduced
    existing.links.push(...add.links)
    for (const ev of add.events) {
      if (!existing.events.some(e => e.date === ev.date)) existing.events.push(ev)
    }
    existing.events.sort((a, b) => b.date.localeCompare(a.date))
  } else {
    merged.push(add)
    byLegal.set(add.fullName, add)
  }
}

export const suppliers = merged
export const intermediaries: typeof via = { ...via, ...additionalIntermediaries }
export const retiredIds = retired
