import { byMerchant, bySupplier, groupBy, hasTrade, type Side, type searchCatalog } from './catalog.ts'
import { intermediaries } from './data/index.ts'
import type { Supply } from './data/downstream/schema.ts'
import type { Art, Link, Partner, Supplier } from './data/schema.ts'
import { placeName } from './regions.ts'
import { kinds, relationships, statusAt, supplySortDate, whenLabel, type Relation } from './downstream.ts'

// Keep the two kinds of evidence separate. A failed sample does not prove
// a sale, and a sale must not add a buyer to the inspection catalogue.
export type TraceMode = 'graph' | 'columns' | 'timeline'
export type Pivot = 'up' | 'down'
export type TraceEdge = {
  key: string
  art: Art
  supplier: Supplier
  target: { key: string; name: string; full: string; place: string; role: string }
  via?: string
  product: string
  when: string
  basis: string
  order: string
  disclosed: string
  count: number
} & ({ trade: Relation; record: Supply; samples?: never } | { trade?: never; record?: never; samples: Link[]; shop: Partner })

const intermediates = new Map(relationships.map(({latest}) => [latest.full, latest.name]))

export function tradeEdges(rows: Relation[]): TraceEdge[] {
  return rows.map(row => {
    // The diagram must not pair the latest unrelated purchase with a failed lot.
    // Keep the actual latest record on the relation for sorting and display.
    const s = row.records.find(item => item.sample) ?? row.latest
    return {
      art:s.sample?.rowId ? row.supplier.links.find(l=>l.rowId===s.sample?.rowId)?.art ?? row.supplier.art : row.supplier.art,
      trade: row, record: s, supplier: row.supplier, key: row.key, product: s.product, count: row.records.length,
      target: { key: s.full, name: s.name, full: s.full, role: kinds[s.kind], place: s.place },
      via: s.via && (intermediates.get(s.via) ?? s.via), when: whenLabel(s), basis: s.basis,
      order: supplySortDate(s), disclosed: s.refs[0].date,
    }
  })
}

function sampleEdge(supplier: Supplier, samples: Link[]): TraceEdge {
  const first = samples[0]
  const shop = first.target
  const via = first.via?.map(id => intermediaries[id].name).join(' → ')
  const date = first.eventDate ?? first.sources[0].date
  return {
    art:first.art ?? supplier.art, key: supplier.id + '/' + shop.id, supplier, shop, samples, count: samples.length,
    target: { key: shop.id, name: shop.name, full: shop.fullName || shop.name, place: placeName(shop.place), role: shop.kind },
    via, product: first.item, when: first.period, order: date, disclosed: date,
    basis: via ? '间接供货' : hasTrade(first) ? '购销记录' : '抽检关联',
  }
}

export function sampleEdges(result: ReturnType<typeof searchCatalog>, side: Side): TraceEdge[] {
  return side === 'supplier'
    ? result.found.flatMap(({ supplier, links }) => byMerchant(links).map(g => sampleEdge(supplier, g)))
    : result.partners.flatMap(p => bySupplier(p.incoming).map(g => sampleEdge(g[0].supplier, g)))
}

export function groupEdges(edges: TraceEdge[], pivot: Pivot) {
  return groupBy(edges, e => pivot === 'up' ? e.supplier.id : e.target.key)
}

export function productLabel(edge: TraceEdge) {
  const names = edge.samples?.map(s => s.item) ?? [edge.product]
  return [...new Set(names.map(s => s.split(' · ')[0]))].join('、')
}

export type Branch = { leaves: TraceEdge[]; middle?: TraceEdge }
export const connected = (branch: Branch, edge: TraceEdge) => branch.middle === edge || branch.leaves.includes(edge)

// A named intermediary may also have its own direct purchase record. Reuse
// it only within this selection and only for the same supplier, product and
// disclosed entity. A missing or filtered purchase must never be inferred.
export function graphPages(rows: TraceEdge[], reverse: boolean) {
  const named = new Map<string, TraceEdge>()
  if (!reverse) {
    for (const edge of rows) {
      const full = edge.record?.via
      if (!full) continue
      const purchase = rows.find(e => e.trade && !e.via && e.target.full === full &&
        e.supplier.id === edge.supplier.id && productLabel(e) === productLabel(edge))
      if (purchase) named.set(edge.key, purchase)
    }
  }
  const hubs = new Set(named.values())
  const leaves = rows.filter(e => !hubs.has(e))
  const branches = groupBy(leaves, e => JSON.stringify([
    e.record?.via || e.via, productLabel(e), e.record ? e.record.timing === 'report' : e.basis,
  ]))
  const pages: Branch[][] = []
  let space = 0
  for (const group of branches) {
    const middle = named.get(group[0].key)
    for (let j = 0; j < group.length;) {
      // Keep all recipients of the same named intermediary together.
      if (!space || (middle && space < group.length - j)) {
        pages.push([])
        space = 4
      }
      const selection = group.slice(j, j + space)
      pages[pages.length - 1].push({ leaves: selection, middle })
      space -= selection.length
      j += selection.length
    }
  }
  return pages
}

// A timeline uses each observation's own date and product. Do not put older
// purchases or samples under the latest transaction for that pair.
export function chronology(edges: TraceEdge[], published = false, ascending = false) {
  const dated = edges.flatMap(edge => {
    if (edge.trade) return tradeEdges(edge.trade.records.map(s => ({
      ...edge.trade, latest: s, records: [s],
    })))
    return edge.samples.map(sample => sampleEdge(edge.supplier, [sample]))
  }).map((edge, index) => ({ edge, index, date: published ? edge.disclosed : edge.order }))
  dated.sort((a,b) => Number(!a.date) - Number(!b.date) ||
    (ascending ? 1 : -1) * a.date.localeCompare(b.date) || a.index - b.index)
  return groupBy(dated, item => item.date.slice(0,4))
}

export type TimelineFilters = { axis: 'trade' | 'published'; direction: 'newest' | 'oldest'; year: string }
export function timelineData(edges: TraceEdge[], options: TimelineFilters) {
  const trade = !!edges[0]?.trade
  const published = !trade || options.axis === 'published'
  const years = chronology(edges, published, options.direction === 'oldest')
  const buckets = years.map(items => ({ id: items[0].date.slice(0,4) || 'unknown', items }))
  const visible = buckets.filter(g => !options.year || g.id === options.year)
  const shown = visible.flatMap(g => g.items.map(t => t.edge))
  return { trade, published, buckets, visible, shown, total: years.reduce((sum,g) => sum + g.length, 0) }
}

export function explainEdge(edge: TraceEdge) {
  if (!edge.trade) return edge.via ? '通报列明中间环节' : edge.basis === '抽检关联' ? '抽检列名，不推断直接采购' : '通报列明购销记录'
  if (edge.via) return '经中间商供货'
  const s = edge.record
  if (s.timing === 'report') return '客户销售额，品项未披露'
  if (s.timing === 'window') return '区间内列名，单日未披露'
  if (s.timing === 'unknown') return '供货日未披露'
  return s.basis
}

export function edgeStatus(edge: TraceEdge) {
  return edge.trade ? statusAt(edge.record) : 'failed' as const
}
