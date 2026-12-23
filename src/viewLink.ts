import { categories, index, kinds, outlets, proofs, recordScopes, reviewFilters, type Mode, type Refinements, type Side, type Sort } from './catalog.ts'
import { asGrade } from './health/profiles.ts'
import type { Category } from './data/schema.ts'
import { inRegion, type Region } from './regions.ts'

export type View = {
  filters: Refinements & { category: Category | '' }
  side: Side
  sort: Exclude<Sort, 'curated'>
  mode: Mode
  focus?: string
  year?: string
  direction?: 'newest' | 'oldest'
  query: string
}

// The link is only produced when the user requests it. No private list state,
// notes, browser history, tracking parameters or other URL parameters are copied.
export function viewHash({ filters, side, sort, mode, query, focus, year, direction }: View) {
  const params = new URLSearchParams()
  if (side === 'partner') params.set('side', 'partner')
  if (filters.region.key) params.set(filters.region.scope, filters.region.key)
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.proof) params.set('proof', filters.proof)
  if (filters.grade) params.set('grade', filters.grade)
  if (filters.record) params.set('record', filters.record)
  if (filters.review) params.set('review', filters.review)
  if (filters.category) params.set('category', filters.category)
  if (sort !== 'latest') params.set('sort', sort)
  if (mode !== 'cards') params.set('mode', mode)
  if (mode === 'timeline') {
    if (year) params.set('year',year)
    if (direction === 'oldest') params.set('direction', direction)
  }
  if (focus && (mode === 'graph' || mode === 'columns')) params.set('focus',focus)
  if (query.trim()) params.set('q', query.trim().slice(0, 100))
  return '#/home' + (params.size ? '?' + params.toString() : '')
}

export function parseView(hash: string): View & { unavailable: boolean } {
  const params = new URLSearchParams(hash.startsWith('#/home?') ? hash.slice(7) : '')
  const scope = params.has('supplier') ? 'supplier' : 'partner'
  const key = params.get(scope) || ''
  const collection = scope === 'supplier' ? index : outlets
  const region: Region = { scope, key }
  // An old link to passing samples must never fall back to a list of failures.
  // Old proof=failed links are now equivalent to the entire public catalog.
  const unavailable = (!!key && ![...collection.values()].some(p => inRegion(p.place, key))) ||
    params.getAll('proof').some(p => p !== 'failed' && !proofs.some(o => o.value === p)) ||
    params.getAll('kind').some(k => !kinds.some(o => o.value === k)) ||
    params.getAll('record').some(r => !recordScopes.some(o => o.value === r)) ||
    params.getAll('review').some(r => !reviewFilters.some(o => o.value === r)) ||
    params.getAll('grade').some(g => !asGrade(g)) || params.getAll('grade').length>1 ||
    params.getAll('category').some(c => c && !categories.some(o => o === c))
  const focus = params.get('focus') || ''
  const [supplier, shop] = focus.split('/')
  const knownEdge = index.get(supplier)?.links.some(l => l.target.id === shop)
  const year = params.get('year') || ''
  const modes: Mode[] = ['cards', 'list', 'graph', 'columns', 'timeline']
  const sorts = ['latest', 'earliest', 'name', 'area', 'records', 'links'] as const
  return {
    unavailable,
    focus: knownEdge && focus === supplier + '/' + shop ? focus : '',
    year: /^20\d{2}$/.test(year) ? year : '',
    direction: params.get('direction') === 'oldest' ? 'oldest' : 'newest',
    filters: {
      region,
      grade: asGrade(params.get('grade')),
      kind: kinds.find(k => k.value === params.get('kind'))?.value ?? '',
      proof: proofs.find(k => k.value === params.get('proof'))?.value ?? '',
      record: recordScopes.find(r => r.value === params.get('record'))?.value ?? '',
      review: reviewFilters.find(r => r.value === params.get('review'))?.value ?? '',
      category: categories.find(c => c === params.get('category')) ?? '',
    },
    query: (params.get('q') ?? '').trim().slice(0, 100),
    side: params.get('side') === 'partner' ? 'partner' : 'supplier',
    sort: sorts.find(s => s === params.get('sort')) ?? 'latest',
    mode: modes.find(mode => mode === params.get('mode')) ?? 'cards',
  }
}
