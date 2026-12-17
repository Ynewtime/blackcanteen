import { sampleRole, sampleSummary, scopes, type Scope } from './sampleContext.ts'
import type { TimelineFilters, TraceMode } from './tracing.ts'
import { categories, dotDate, index, matches, namesOf } from './catalog.ts'
import { byName } from './regions.ts'
import { reviewedOn } from './data/index.ts'
import { reviews, supplies } from './data/downstream/index.ts'
import type { CustomerKind, Review, Supply, SupplyStatus, TimeKind } from './data/downstream/schema.ts'
import type { Category, Supplier } from './data/schema.ts'

export const statuses = {
  current: '当前供货', recent: '近期供货', history: '历史供货', uncertain: '时间待核', ended: '曾停采',
} as const
// Reports confirm historical sales at company level. The date filter still
// groups these with other dated history, without implying a specific delivery.
export function statusLabel(item: Supply, status: SupplyStatus = statusAt(item)) {
  return item.sale && status === 'history' ? '历史交易' : statuses[status]
}

export const kinds = {
  '餐饮': '餐饮品牌与门店', '商超': '生鲜与商超', '小店': '小店与摊位', '其他': '其他企业',
} as const
export const orderings = {
  priority: '近期供货优先', retail: '餐饮零售优先', latest: '最近确认', published: '最近披露', customer: '下游名称', supplier: '供应商名称',
} as const

export type Relation = {
  key: string; supplier: Supplier; latest: Supply; records: Supply[]
}

export function whenLabel(item: Supply) {
  if (!item.when) return '日期未披露'
  if (item.when.endsWith('-H1')) return item.when.slice(0, 4) + ' 年上半年'
  if (item.when.includes('/')) {
    const [a,b] = item.when.split('/')
    return dotDate(a) + ' 至 ' + dotDate(a.slice(0,4) === b.slice(0,4) ? b.slice(5) : b)
  }
  return item.when.length === 4 ? item.when + ' 年' : dotDate(item.when)
}

// Dates are calendar dates in the disclosed data. Never use the viewer's time
// zone or today's clock to silently advance an old manual review.
const iso = (date: Date) => date.toISOString().slice(0, 10)
function monthEnd(year: number, month: number) {
  return iso(new Date(Date.UTC(year, month, 0)))
}
export function halfYearStart(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  // Clamp e.g. August 31 to February 28/29 instead of overflowing into March.
  const last = monthEnd(y, m - 6)
  return last.slice(0,8) + String(Math.min(d, Number(last.slice(8)))).padStart(2, '0')
}
export const recentFrom = halfYearStart(reviewedOn)

export function supplyBounds(when: string): [string, string] | undefined {
  if (!when) return undefined
  if (when.endsWith('-H1')) return [when.slice(0,4) + '-01-01', when.slice(0,4) + '-06-30']
  if (when.includes('/')) {
    const [a,b] = when.split('/')
    return [a,b]
  }
  if (when.length === 4) return [when + '-01-01', when + '-12-31']
  if (when.length === 7) return [when + '-01', monthEnd(Number(when.slice(0,4)), Number(when.slice(5)))]
  return [when, when]
}

// Preserve partial dates. A year without a month must not get a fictitious
// December transaction ahead of dated sales. Use an explicit report or
// shipment interval's end only for sorting, never as a delivery date.
export const supplySortDate = (item: Supply) =>
  item.timing === 'report' || item.timing === 'window' ? supplyBounds(item.when)?.[1] ?? '' : item.when

export function statusAt(item: Supply, date: string = reviewedOn): SupplyStatus {
  if (item.state === 'ended') return 'ended'
  if (item.state === 'current' && item.activeOn === date) return 'current'
  const span = supplyBounds(item.when)
  if (!span || item.timing === 'unknown') return 'uncertain'
  const start = date === reviewedOn ? recentFrom : halfYearStart(date)
  const [first, last] = span
  if (first > last || first > date) return 'uncertain'
  if (last < start) return 'history'
  if (first < start) return 'uncertain'
  // A month/year of an observed trade can include dates after this review,
  // but the trade was already recorded. Reports and windows must be closed.
  if (last > date && !(item.timing === 'trade' && item.when.length <= 7 && item.refs[0].date <= date)) return 'uncertain'
  return 'recent'
}

export function timingNote(item: Supply) {
  if (statusAt(item) === 'uncertain') return item.when
    ? '披露期间跨过 ' + dotDate(recentFrom) + '，无法判定交易是否发生在近半年。'
    : '供货日期未披露，不能用生产日、批次或报道日期判断是否在近半年。'
  if (item.timing === 'window') return '只确认列名企业在该区间内有发货记录，区间截止日不代表单家收货日。'
  if (statusAt(item) === 'recent') return '近半年内有明确供货记录，核查日是否仍在供货待确认。'
  if (statusAt(item) === 'ended') return '该主体有过停采记录，后续是否恢复采购未知。'
  return ''
}

function compareDates(a: Supply, b: Supply) {
  return supplySortDate(b).localeCompare(supplySortDate(a)) || b.refs[0].date.localeCompare(a.refs[0].date)
}

export function groupSupplies(data: Supply[]) {
  const grouped = new Map<string, Relation>()
  for (const item of data) {
    const supplier = index.get(item.id)
    if (!supplier) throw Error('下游记录缺少供应商 ' + item.id)
    // Exact disclosed identity, not fuzzy brand matching. Do not collapse branches.
    const key = item.id + '/' + item.full
    const existing = grouped.get(key)
    if (existing) existing.records.push(item)
    else grouped.set(key, { key, supplier, latest: item, records: [item] })
  }
  for (const row of grouped.values()) {
    row.records.sort(compareDates)
    row.latest = row.records[0]
  }
  return [...grouped.values()]
}

export const relationships = groupSupplies(supplies)
export const reviewIndex = new Map(reviews.map(c => [c.id, c]))
export const byUpstream = new Map(reviews.map(c => [c.id, relationships.filter(r => r.supplier.id === c.id)]))
export const activeCount = relationships.filter(r => statusAt(r.latest, reviewedOn) === 'current').length
export const covered = reviews.filter(c => byUpstream.get(c.id)?.length).length

// A disclosure giving only a brand does not establish a city. A disclosed
// company location does not locate all its stores.
export const locations = [...new Set(relationships.flatMap(({ latest }) => {
  const [province, city] = latest.place.split(' · ')
  return city ? [province, province + ' · ' + city] : province ? [province] : []
}))].sort(byName)

export const timeKinds = { trade: '购销时间', report: '销售报告期', statement: '供货披露', window: '发货区间', unknown: '供货日未披露' } as const
export const coverages = { known: '已查到下游', missing: '未确认下游' } as const

export type DirectoryFilter = TimelineFilters & {
  scope: Scope | ''
  category: Category | ''
  pivot: 'up' | 'down'
  focus: string
  coverage: keyof typeof coverages | ''
  timing: TimeKind | ''
  q: string; supplier: string; kind: CustomerKind | ''; region: string; status: SupplyStatus | ''
  sort: keyof typeof orderings; view: 'list' | 'reviews' | TraceMode
}
export const defaultDirectory: DirectoryFilter = {
  axis: 'trade', direction: 'newest', year: '',
  scope: '', category: '', pivot: 'up', focus: '', q: '', supplier: '', kind: '', region: '', status: '', sort: 'priority', view: 'list', coverage: '', timing: '',
}

export function directoryHash(fields: Partial<DirectoryFilter> = {}) {
  const p = new URLSearchParams()
  for (const key of Object.keys(defaultDirectory) as (keyof DirectoryFilter)[]) {
    if (fields[key] && fields[key] !== defaultDirectory[key]) p.set(key, fields[key])
  }
  return '#/downstream' + (p.size ? '?' + p.toString() : '')
}

export function parseDirectory(hash: string): DirectoryFilter | undefined {
  const sep = hash.indexOf('?')
  const p = new URLSearchParams(sep === -1 ? '' : hash.slice(sep + 1))
  if (new Set(p.keys()).size !== p.size) return undefined
  const next = { ...defaultDirectory, ...Object.fromEntries(p) }
  if (Object.keys(next).some(k => !Object.hasOwn(defaultDirectory, k))
    || (next.supplier && !reviewIndex.has(next.supplier))
    || (next.scope && !Object.hasOwn(scopes, next.scope))
    || (next.status && !Object.hasOwn(statuses, next.status))
    || (next.kind && !Object.hasOwn(kinds, next.kind))
    || (next.region && !locations.includes(next.region) && next.region !== 'unknown')
    || !Object.hasOwn(orderings, next.sort) || !['list', 'reviews', 'graph', 'columns', 'timeline'].includes(next.view)
    || !['trade','published'].includes(next.axis) || !['newest','oldest'].includes(next.direction)
    || (next.year && !/^(?:20\d{2}|unknown)$/.test(next.year))
    || (next.view !== 'timeline' && (next.year || next.axis !== 'trade' || next.direction !== 'newest'))
    || (next.category && !categories.includes(next.category))
    || !['up','down'].includes(next.pivot)
    || (next.focus && !relationships.some(row => row.key === next.focus))
    || (next.timing && !Object.hasOwn(timeKinds, next.timing))
    || (next.coverage && !Object.hasOwn(coverages, next.coverage))
    || (next.view === 'reviews' ? !!(next.focus || next.scope || next.category || next.pivot !== 'up' || next.timing || next.status || next.kind || next.region || next.supplier || next.sort !== defaultDirectory.sort) : !!next.coverage)
    || next.q.length > 100) return undefined
  return next
}

const dateTie = (a: Relation, b: Relation) => compareDates(a.latest, b.latest) || byName(a.latest.name, b.latest.name)
const sorts: Record<DirectoryFilter['sort'], (a: Relation, b: Relation) => number> = {
  priority: (a, b) => Number(statusAt(b.latest) === 'current') - Number(statusAt(a.latest) === 'current')
    || Number(statusAt(b.latest) === 'recent') - Number(statusAt(a.latest) === 'recent') || sorts.retail(a,b),
  retail: (a, b) => Number(a.latest.kind === '其他') - Number(b.latest.kind === '其他') || dateTie(a, b),
  latest: dateTie,
  published: (a, b) => b.latest.refs[0].date.localeCompare(a.latest.refs[0].date) || dateTie(a, b),
  customer: (a, b) => byName(a.latest.name, b.latest.name) || dateTie(a, b),
  supplier: (a, b) => byName(a.supplier.name, b.supplier.name) || dateTie(a, b),
}

export function directoryRows(f: DirectoryFilter) {
  // Match an actual observation before date ordering. A later, unrelated
  // purchase must not replace the inspected transaction in a batch-only view.
  const rows = f.scope === 'unlinked' ? relationships.filter(row => sampleRole(row) === 'unlinked')
    : f.scope ? groupSupplies(supplies.filter(s => s.sample && (f.scope === 'linked' || s.sample.role === f.scope)))
    : relationships
  // Match all search terms on a single record. A search for strawberries
  // must not inherit a shop's failed inspection of oranges from another day.
  const all = rows.flatMap(row => {
    const { supplier, latest, records } = row
    if (f.category && supplier.category !== f.category) return []
    if (f.supplier && supplier.id !== f.supplier) return []
    if (f.kind && latest.kind !== f.kind) return []
    if (f.region === 'unknown' ? !!latest.place : (f.region && latest.place !== f.region && !latest.place.startsWith(f.region + ' · '))) return []
    if (!f.q.trim() && !f.timing) return [row]
    const found = records.filter(s => (!f.timing || s.timing === f.timing) && matches(f.q,
      ...namesOf(supplier), supplier.category, s.name, s.full, s.place, kinds[s.kind],
      s.product, s.via, s.basis, s.sale && '财报客户 公司销售额'))
    if (!found.length) return []
    return [found.length === records.length ? row : {...row, records:found, latest:found[0]}]
  }).sort(sorts[f.sort])
  const filtered = f.status ? all.filter(r => statusAt(r.latest, reviewedOn) === f.status) : all
  return { all, filtered }
}

export function directoryReviews(q: string, coverage: DirectoryFilter['coverage'] = ''): Review[] {
  return reviews.filter(c => (!coverage || (coverage === 'known') === !!byUpstream.get(c.id)?.length)
    && matches(q, ...namesOf(index.get(c.id)!), c.summary))
}

export function countBuyers(rows: Relation[]) {
  return new Set(rows.map(r => r.latest.full)).size
}

export const method = '人工核查至 ' + reviewedOn + '。近期供货指 ' + recentFrom + ' 至 ' + reviewedOn + ' 有明确供货记录，不代表持续供货。单凭交易不能认定收到问题批次。抽检与经手情况仅限注明的样品。未见续供证据，也不能推定已停供。'

export function directoryCsv(rows: Relation[]) {
  const header = ['供应商', '下游名称', '下游全称或品牌', '业态', '下游地区', '关系状态', '最近可确认时间', '时间含义',
    '中间商', '商品或记录范围', '其他时间信息', '供货说明', '主要来源', '主要来源日期', '原文定位', '原文链接', '补充来源', '资料条数', '同一关系的其他记录', '状态依据',
    '与不合格样品的关系', '关联说明', '上游收录原因（限该样品）', '实际受检单位', '抽检样品所列时间', '抽检披露日', '抽检原文定位', '抽检原文', '核查说明']
  return [header, ...rows.map(row => {
    const { supplier, latest: s, records } = row
    const [ref, ...rest] = s.refs
    const extra = [...rest, ...records.slice(1).flatMap(r => r.refs)].map(r => r.publisher + ' ' + r.date + ' ' + r.locator + ' ' + r.url)
    const earlier = records.slice(1).map(r => [whenLabel(r), r.basis, r.product, r.refs[0].locator].join(' · '))
    return [supplier.fullName, s.name, s.full, kinds[s.kind], s.place || '未列明', statuses[statusAt(s, reviewedOn)],
      whenLabel(s), s.basis === timeKinds[s.timing] ? s.basis : timeKinds[s.timing] + ' · ' + s.basis, s.via || '', s.product, s.context || '', s.note,
      ref.publisher + '《' + ref.title + '》', ref.date, ref.locator, ref.url, [...new Set(extra)].join(' / '), String(records.length), earlier.join(' / '), timingNote(s), ...sampleSummary(row), method]
  })]
}

export function reviewsCsv(items: Review[]) {
  return [['供应商', '已确认关系数', '其中当前供货', '其中近期供货', '其中历史供货', '其中时间待核', '其中曾停采', '核查日期', '核查说明', '公开来源', '具名下游及最近可确认时间'],
    ...items.map(c => {
      const rows = byUpstream.get(c.id)!
      const list = rows.slice().sort(dateTie).map(({ latest: s }) =>
        [s.full === s.name ? s.full : s.name + '（' + s.full + '）', whenLabel(s), s.basis, statuses[statusAt(s, reviewedOn)]].join(' · '))
      return [index.get(c.id)!.fullName, String(rows.length), ...Object.keys(statuses).map(key => String(rows.filter(r => statusAt(r.latest) === key).length)),
        reviewedOn, c.summary, c.urls.join(' '), list.join(' / ') || '未确认下游']
    })]
}
