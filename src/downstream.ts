import { dotDate, index, matches, namesOf } from './catalog.ts'
import { byName } from './regions.ts'
import { reviewedOn } from './data/index.ts'
import { reviews, supplies } from './data/downstream/index.ts'
import type { CustomerKind, Review, Supply, SupplyStatus, TimeKind } from './data/downstream/schema.ts'
import type { Supplier } from './data/schema.ts'

export const statuses = {
  current: '当前供货', history: '历史供货', ended: '曾停采',
} as const
export const kinds = {
  '餐饮': '餐饮品牌与门店', '商超': '生鲜与商超', '小店': '小店与摊位', '其他': '其他企业',
} as const
export const orderings = {
  priority: '餐饮零售优先', latest: '最近确认', published: '最近披露', customer: '下游名称', supplier: '供应商名称',
} as const

export type Relation = {
  key: string; supplier: Supplier; latest: Supply; records: Supply[]
}

export function whenLabel(item: Supply) {
  if (!item.when) return '日期未披露'
  if (item.when.endsWith('-H1')) return item.when.slice(0, 4) + ' 年上半年'
  if (item.when.includes('/')) return item.when.split('/').map((d, i) => dotDate(i ? d.slice(5) : d)).join(' – ')
  return item.when.length === 4 ? item.when + ' 年' : dotDate(item.when)
}

// Sort on the end of a disclosed interval only for ordering. Never show an
// invented day or substitute a publication date for an undisclosed transaction.
function sortDate(item: Supply) {
  if (item.when.endsWith('-H1')) return item.when.slice(0, 4) + '-06-30'
  if (item.timing === 'report' && item.when.length === 4) return item.when + '-12-31'
  return item.when.split('/').at(-1) ?? ''
}

export function statusAt(item: Supply, date: string) {
  if (item.state === 'current' && item.activeOn !== date) return 'history'
  return item.state
}

function compareDates(a: Supply, b: Supply) {
  return sortDate(b).localeCompare(sortDate(a)) || b.refs[0].date.localeCompare(a.refs[0].date)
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

export const timeKinds = { trade: '购销时间', report: '销售报告期', statement: '供货披露', unknown: '供货日未披露' } as const
export const coverages = { known: '已查到下游', missing: '未确认下游' } as const

export type DirectoryFilter = {
  coverage: keyof typeof coverages | ''
  timing: TimeKind | ''
  q: string; supplier: string; kind: CustomerKind | ''; region: string; status: SupplyStatus | ''
  sort: keyof typeof orderings; view: 'list' | 'reviews'
}
export const defaultDirectory: DirectoryFilter = {
  q: '', supplier: '', kind: '', region: '', status: '', sort: 'priority', view: 'list', coverage: '', timing: '',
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
    || (next.status && !Object.hasOwn(statuses, next.status))
    || (next.kind && !Object.hasOwn(kinds, next.kind))
    || (next.region && !locations.includes(next.region) && next.region !== 'unknown')
    || !Object.hasOwn(orderings, next.sort) || !['list', 'reviews'].includes(next.view)
    || (next.timing && !Object.hasOwn(timeKinds, next.timing))
    || (next.coverage && !Object.hasOwn(coverages, next.coverage))
    || (next.view === 'reviews' ? !!(next.timing || next.status || next.kind || next.region || next.supplier || next.sort !== defaultDirectory.sort) : !!next.coverage)
    || next.q.length > 100) return undefined
  return next
}

const dateTie = (a: Relation, b: Relation) => compareDates(a.latest, b.latest) || byName(a.latest.name, b.latest.name)
const sorts: Record<DirectoryFilter['sort'], (a: Relation, b: Relation) => number> = {
  priority: (a, b) => Number(statusAt(b.latest, reviewedOn) === 'current') - Number(statusAt(a.latest, reviewedOn) === 'current')
    || Number(a.latest.kind === '其他') - Number(b.latest.kind === '其他') || dateTie(a, b),
  latest: dateTie,
  published: (a, b) => b.latest.refs[0].date.localeCompare(a.latest.refs[0].date) || dateTie(a, b),
  customer: (a, b) => byName(a.latest.name, b.latest.name) || dateTie(a, b),
  supplier: (a, b) => byName(a.supplier.name, b.supplier.name) || dateTie(a, b),
}

export function directoryRows(f: DirectoryFilter) {
  const all = relationships.filter(({ supplier, latest, records }) => {
    if (f.supplier && supplier.id !== f.supplier) return false
    if (f.kind && latest.kind !== f.kind) return false
    if (f.timing && latest.timing !== f.timing) return false
    if (f.region === 'unknown' ? !!latest.place : (f.region && latest.place !== f.region && !latest.place.startsWith(f.region + ' · '))) return false
    return matches(f.q, ...namesOf(supplier), latest.name, latest.full, latest.place, kinds[latest.kind],
      ...records.flatMap(s => [s.product, s.via, s.basis]))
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

export const method = '人工核查至 ' + reviewedOn + '。供货记录不能证明收到了问题批次。未见续供证据，也不能推定已停供。'

export function directoryCsv(rows: Relation[]) {
  const header = ['供应商', '下游名称', '下游全称或品牌', '业态', '下游地区', '关系状态', '最近可确认时间', '时间含义',
    '中间商', '商品或记录范围', '其他时间信息', '供货说明', '主要来源', '主要来源日期', '原文定位', '原文链接', '补充来源', '资料条数', '同一关系的其他记录', '核查说明']
  return [header, ...rows.map(({ supplier, latest: s, records }) => {
    const [ref, ...rest] = s.refs
    const extra = [...rest, ...records.slice(1).flatMap(r => r.refs)].map(r => r.publisher + ' ' + r.date + ' ' + r.locator + ' ' + r.url)
    const earlier = records.slice(1).map(r => [whenLabel(r), r.basis, r.product, r.refs[0].locator].join(' · '))
    return [supplier.fullName, s.name, s.full, kinds[s.kind], s.place || '未列明', statuses[statusAt(s, reviewedOn)],
      whenLabel(s), s.basis === timeKinds[s.timing] ? s.basis : timeKinds[s.timing] + ' · ' + s.basis, s.via || '', s.product, s.context || '', s.note,
      ref.publisher + '《' + ref.title + '》', ref.date, ref.locator, ref.url, [...new Set(extra)].join(' / '), String(records.length), earlier.join(' / '), method]
  })]
}

export function reviewsCsv(items: Review[]) {
  return [['供应商', '已确认关系数', '其中当前供货', '核查日期', '核查说明', '公开来源', '具名下游及最近可确认时间'],
    ...items.map(c => {
      const rows = byUpstream.get(c.id)!
      const list = rows.slice().sort(dateTie).map(({ latest: s }) =>
        [s.full === s.name ? s.full : s.name + '（' + s.full + '）', whenLabel(s), s.basis, statuses[statusAt(s, reviewedOn)]].join(' · '))
      return [index.get(c.id)!.fullName, String(rows.length), String(rows.filter(r => statusAt(r.latest, reviewedOn) === 'current').length),
        reviewedOn, c.summary, c.urls.join(' '), list.join(' / ') || '未确认下游']
    })]
}
