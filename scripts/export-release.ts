// Public projections only. No browser storage, account data or personal lists.
import { mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { atlasItems, matchScope, type AtlasItem } from '../src/atlas.ts'
import { mapCsv } from '../src/mapExport.ts'
import { projectRows, sourceRows } from '../src/health/exports.ts'
import { csvText } from '../src/merchantCsv.ts'
import { catalogDate } from '../src/data/index.ts'
import { isSampleLink } from '../src/data/schema.ts'
import release from '../src/data/national.json' with { type: 'json' }
import { defaultDirectory, directoryRows, directoryCsv, directoryReviews, reviewsCsv, scopeLabels } from '../src/downstream.ts'
import { timelineData, tradeEdges } from '../src/tracing.ts'

const dest = resolve(Bun.argv[2] || './dist/export-' + catalogDate)
await mkdir(dest, { recursive: true })
const unique = <T>(xs: T[]) => new Set(xs).size

async function save(name: string, text: string, count: number) {
  assert.ok(text.startsWith('\uFEFF'))
  assert.equal(text.trimEnd().split('\r\n').length, count + 1)
  const path = join(dest, name + '.csv')
  const file = Bun.file(path)
  if (await file.exists()) {
    const previous = await file.text()
    if (previous !== text) throw Error('文件已存在且内容不同，请选择新目录 ' + path)
  } else {
    await Bun.write(path, text)
  }
  console.log(count, name)
}

const table = (name: string, rows: string[][]) => {
  assert.ok(rows.every(r => r.length === rows[0].length), name)
  return save(name, csvText(rows), rows.length - 1)
}

const full = atlasItems()
const samples = full.filter(r => isSampleLink(r.link))
const added = samples.filter(r => r.link?.origin)
const linked = samples.filter(r => matchScope(r, 'linked'))
const cases = added.filter(r => r.link?.origin === 'case')
assert.equal(added.length, release.rows.length)
assert.equal(unique(samples.map(r => r.id)), samples.length)

for (const [title, rows] of [
  ['01-地图明细-全部不合格样品', samples],
  ['02-本轮补录-不合格样品', added],
  ['03-本轮补录-核查处置', cases],
  ['04-有供货依据的样品', linked],
] as const) await save(title, mapCsv(rows), rows.length)

const groups = directoryRows(defaultDirectory).filtered
const timeline = timelineData(tradeEdges(groups), defaultDirectory)
const orders = directoryCsv(timeline.shown.map(edge => edge.trade!))
orders[0][6] = '本条记录时间'
await table('05-下游企业名单-问题批次', directoryCsv(groups))
await table('06-供货明细-问题批次', orders)
await table('07-近期供货-问题批次', directoryCsv(directoryRows({ ...defaultDirectory, status: 'recent' }).filtered))
await table('08-上游核查-问题批次', reviewsCsv(directoryReviews('', '', 'linked'), 'linked'))

// Count at the sampled end, never at a guessed place of manufacture or head office.
const location = (row: AtlasItem) => row.link?.target.place?.province || '未披露'
const areas = [...new Set(added.map(location))].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
const published = (row: AtlasItem, year: string) => row.date.startsWith(year + '-')
const earliest = added.map(r => r.date).sort()[0]
const collectionStart = earliest < '2023-12-18' ? earliest : '2023-12-18'
const firstYear = Number(collectionStart.slice(0, 4))
const years = Array.from({ length: Number(catalogDate.slice(0, 4)) - firstYear + 1 }, (_, i) => String(firstYear + i))
const monthDay = (day: string) => Number(day.slice(5, 7)) + '月' + Number(day.slice(8, 10)) + '日'
const yearLabels = years.map((y, i) => y + '年' + (i === 0 ? monthDay(collectionStart) + '起' : '') +
  (i === years.length - 1 ? '截至' + monthDay(catalogDate) : '') + '披露')
assert.ok(added.every(r => r.date >= collectionStart && r.date <= catalogDate && years.includes(r.date.slice(0, 4))))

const counts = (area: string) => {
  const rows = added.filter(row => !area || location(row) === area)
  const merchants = new Set(rows.map(r => r.link!.target.id))
  const withOrder = rows.filter(r => matchScope(r, 'linked'))
  const producers = rows.filter(r => r.labelled)
  const direct = rows.filter(r => r.link?.origin === 'retail' || r.link?.origin === 'self')
  const checks = rows.filter(r => r.link?.origin === 'case')
  assert.equal(withOrder.length + producers.length + direct.length, rows.length)
  return [area || '合计（各列单独去重）', rows.length, merchants.size, unique(rows.map(r => r.supplier.id)),
    withOrder.length, checks.length, producers.length, direct.length, ...years.map(y => rows.filter(r => published(r, y)).length)]
    .map(String)
}
await table('09-本轮补录-受检地覆盖', [
  ['受检单位所在地', '新增样品记录', '新增记录涉及受检单位数', '对应上游名称数', '有供货依据的样品', '其中核查处置', '仅标称生产或进口', '自产自制或直抽受检', ...yearLabels],
  ...areas.map(counts), counts(''),
])

const pages = new Map(release.sources.map(([issuer, date, title, url]) => [url, {
  issuer, date, title, url, attachments: new Set<string>(), refs: new Set<string>(), primary: new Set<string>(),
}]))
for (const source of release.sources) if (source[4]) pages.get(source[3])!.attachments.add(source[4])
for (const row of added) {
  pages.get(row.link!.sources[0].url)!.primary.add(row.id)
  for (const source of row.link!.sources) pages.get(source.url)?.refs.add(row.id)
}
for (const page of pages.values()) assert.ok(page.refs.size)
await table('10-本轮补录-监管原文索引', [
  ['披露日期', '发布机构', '原文标题', '监管原文', '相关附件', '作为主来源的记录数', '包含补充引用的记录数', '涉及记录编号'],
  ...[...pages.values()].sort((a, b) => b.date.localeCompare(a.date) || a.url.localeCompare(b.url))
    .map(p => [p.date, p.issuer, p.title, p.url, [...p.attachments].join(' '), String(p.primary.size), String(p.refs.size), [...p.refs].join(' ')]),
])

const other = full.filter(r => !r.link && r.orders.length > 0)
await save('11-单列-普通往来逐笔记录', mapCsv(other), other.length)
const unlinked = directoryRows({ ...defaultDirectory, scope: 'unlinked' }).filtered
await table('12-单列-' + scopeLabels.unlinked + '名单', directoryCsv(unlinked))

const health = projectRows(full)
assert.equal(unique(health.slice(1).map(r => r[0])), samples.length)
await table('13-样品逐项检验结果与健康影响', health)
await table('14-健康科普来源索引', sourceRows(samples))
