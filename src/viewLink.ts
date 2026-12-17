import { categories, index, kinds, outlets, proofs, type Mode, type Refinements, type Side, type Sort } from './catalog.ts'
import type { Category } from './data/schema.ts'
import { inRegion, type Region } from './regions.ts'

export type View = {
  filters: Refinements & { category: Category | '' }
  side: Side
  sort: Exclude<Sort, 'curated'>
  mode: Mode
  query: string
}

// The link is only produced when the user requests it. No private list state,
// notes, browser history, tracking parameters or other URL parameters are copied.
export function viewHash({ filters, side, sort, mode, query }: View) {
  const params = new URLSearchParams()
  if (side === 'partner') params.set('side', 'partner')
  if (filters.region.key) params.set(filters.region.scope, filters.region.key)
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.proof) params.set('proof', filters.proof)
  if (filters.category) params.set('category', filters.category)
  if (sort !== 'latest') params.set('sort', sort)
  if (mode !== 'cards') params.set('mode', mode)
  if (query.trim()) params.set('q', query.trim().slice(0, 100))
  return '#/home' + (params.size ? '?' + params.toString() : '')
}

export function parseView(hash: string): View {
  const params = new URLSearchParams(hash.startsWith('#/home?') ? hash.slice(7) : '')
  const scope = params.has('supplier') ? 'supplier' : 'partner'
  const key = params.get(scope) || ''
  const collection = scope === 'supplier' ? index : outlets
  const region: Region = { scope, key: key && [...collection.values()].some(p => inRegion(p.place, key)) ? key : '' }
  const sorts = ['latest', 'earliest', 'name', 'area', 'records', 'links'] as const
  return {
    filters: {
      region,
      kind: kinds.find(k => k.value === params.get('kind'))?.value ?? '',
      proof: proofs.find(k => k.value === params.get('proof'))?.value ?? '',
      category: categories.find(c => c === params.get('category')) ?? '',
    },
    query: (params.get('q') ?? '').trim().slice(0, 100),
    side: params.get('side') === 'partner' ? 'partner' : 'supplier',
    sort: sorts.find(s => s === params.get('sort')) ?? 'latest',
    mode: params.get('mode') === 'list' ? 'list' : 'cards',
  }
}
