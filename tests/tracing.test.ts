import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { counts as snapshot } from './baseline.ts'
import { reviewedOn } from '../src/data/index.ts'
import { isCaseEvent } from '../src/data/schema.ts'
import { supplies, reviews } from '../src/data/downstream/index.ts'
import type { Supply } from '../src/data/downstream/schema.ts'
import { outlets, searchCatalog, upstreamSuppliers } from '../src/catalog.ts'
import { defaultDirectory, directoryRows, directoryHash, directoryCsv, halfYearStart, parseDirectory, recentFrom,
  reviewsCsv, statusAt, statuses, supplyBounds, timingNote, whenLabel } from '../src/downstream.ts'
import { chronology, connected, graphPages, groupEdges, productLabel, sampleEdges, timelineData, tradeEdges } from '../src/tracing.ts'
import { parseView, viewHash } from '../src/viewLink.ts'

const allFilters = {...defaultDirectory,scope:'all' as const}
const all = directoryRows(allFilters).filtered
const trades = tradeEdges(all)
const results = searchCatalog('','','latest')
const inspection = sampleEdges(results, 'supplier')
const example = supplies.find(s => s.name.includes('临沂宝利'))!
const classify = (when: string, changes: Partial<Supply> = {}, date = reviewedOn) =>
  statusAt({...example, when, ...changes}, date)

test('six calendar months are inclusive, clamped at month ends and independent of the system clock', () => {
  assert.equal(recentFrom, '2026-06-23')
  assert.equal(halfYearStart('2024-08-31'), '2024-02-29')
  assert.equal(halfYearStart('2025-08-31'), '2025-02-28')
  assert.equal(halfYearStart('2026-01-31'), '2025-07-31')
  assert.equal(halfYearStart('2026-03-31'), '2025-09-30')
  assert.equal(classify('2026-06-22'), 'history')
  assert.equal(classify('2026-06-23'), 'recent')
  assert.equal(classify('2026-12-23'), 'recent')
  assert.equal(classify('2026-12-24'), 'uncertain')
  assert.equal(classify('2026-06-17', {}, '2026-12-18'), 'history')
  assert.equal(classify('2026-12-01', {state:'ended'}), 'ended')
  assert.equal(classify('2026-12-01', {state:'current',activeOn:reviewedOn}), 'current')
  assert.equal(classify('2026-12-01', {state:'current',activeOn:'2026-12-16'}), 'recent')
  assert.equal(classify('2026-12-01', {state:'current'}), 'recent')
})

test('vague or incomplete dates never become precise deliveries by using publication, sample or production dates', () => {
  assert.deepEqual(supplyBounds('2024-02'), ['2024-02-01','2024-02-29'])
  assert.deepEqual(supplyBounds('2026-H1'), ['2026-01-01','2026-06-30'])
  assert.equal(supplyBounds(''), undefined)
  assert.equal(classify('2026-05'), 'history')
  assert.equal(classify('2026-06'), 'uncertain')
  assert.equal(classify('2026-07'), 'recent')
  assert.equal(classify('2026'), 'uncertain')
  assert.equal(classify('2025'), 'history')
  assert.equal(classify('2026-H1', {timing:'report'}), 'uncertain')
  assert.equal(classify('', {timing:'unknown',context:'2026-12-11 采访'}), 'uncertain')
  assert.equal(classify('2026-06-20/2026-06-23',{timing:'window'}), 'uncertain')
  assert.equal(classify('2026-06-23/2026-12-23',{timing:'window'}), 'recent')
  assert.equal(classify('2026-06-23/2026-12-24',{timing:'window'}), 'uncertain')
  assert.equal(classify('2026-07-31/2026-07-01',{timing:'window'}), 'uncertain')
  const sales = all.find(r => r.latest.name === '上海盒马物联网')!.latest
  assert.equal(statusAt(sales), 'uncertain')
  assert.match(timingNote(sales), /跨过 2026\.06\.23/)
  assert.equal(statusAt(all.find(r => r.latest.name === '海底捞')!.latest), 'history')
})

test('the two export scopes and all five relationship statuses agree', () => {
  const rows = directoryCsv(all).slice(1)
  const audit = reviewsCsv(reviews,'all').slice(1)
  const counts = Object.values(statuses).map(state => rows.filter(r => r[5] === state).length)
  assert.deepEqual(counts, [0,snapshot.recent,snapshot.history,snapshot.uncertain,snapshot.closed])
  assert.deepEqual(counts, counts.map((_,i) => audit.reduce((sum, r) => sum + Number(r[i+2]),0)))
  const recent = rows.filter(r => r[5] === '近期供货' && r[0]==='哈尔滨福润食品有限公司')
  assert.deepEqual(recent.map(r => r[1]), ['日照福之源食品','临沂宏康食品','临沂宝利食品'])
  assert.ok(recent.every(r => r[0] === '哈尔滨福润食品有限公司' && r[3] === '其他企业'))
  assert.equal(recent[0][6], '2026.08.18 至 12.01')
  assert.match(recent[0][15], /eastmoney/)
  assert.ok(recent[0][19].includes('区间截止日'))
  assert.equal(recent[1][6], '2026.10')
  assert.equal(recent[2][6], '2026.09.26')
  const allRecent = directoryRows({...allFilters,status:'recent'}).filtered
  assert.deepEqual(all.filter(r=>statusAt(r.latest)==='recent').map(r=>r.key), allRecent.map(r=>r.key))
  assert.ok(allRecent.every(r => r.latest.when && whenLabel(r.latest) !== '日期未披露'))
  assert.equal(directoryRows({...allFilters,status:'recent',kind:'餐饮'}).filtered.length,allRecent.filter(r=>r.latest.kind==='餐饮').length)
  assert.equal(directoryRows({...allFilters,status:'recent',category:'肉禽及制品'}).filtered.length,3)
  assert.equal(directoryRows({...allFilters,status:'recent',category:'果蔬及制品'}).filtered.length,allRecent.filter(r=>(r.latest.category||r.supplier.category)==='果蔬及制品').length)
})

test('graph and columns group exact entity IDs only, across all pages and directions', () => {
  const standaloneCases = upstreamSuppliers.filter(s => !s.links.length && s.events.some(isCaseEvent)).length
  assert.equal(groupEdges(trades,'up').length,snapshot.known)
  assert.equal(groupEdges(trades,'down').length,snapshot.buyers)
  assert.equal(groupEdges(inspection,'up').length, upstreamSuppliers.length - standaloneCases)
  assert.ok(inspection.length >= snapshot.sampleEdges)
  const other = sampleEdges(results,'partner')
  assert.equal(groupEdges(other,'down').length, outlets.size)
  assert.deepEqual(new Set(other.filter(e => !e.supplier.retailOnly).map(e => e.key)),new Set(inspection.map(e => e.key)))
  for (const edges of [trades,inspection]) {
    for (const reverse of [true,false]) {
      const pages = groupEdges(edges, reverse ? 'down':'up').flatMap(rows => graphPages(rows,reverse))
      const destinations = pages.flat().flatMap(b => b.middle ? [b.middle,...b.leaves] : b.leaves)
      assert.equal(destinations.length,edges.length)
      assert.ok(pages.every(p => p.flatMap(b => b.leaves).length <= 4))
      const branches = pages.flat()
      for (const e of edges) assert.equal(branches.filter(b => connected(b,e)).length,1,e.key)
    }
  }
  const same = groupEdges(trades,'down').find(g => g[0].target.full === '上海盒马物联网有限公司')!
  assert.deepEqual(same.map(e=>e.supplier.id).sort(),['longsheng','qiaogeng'])
  assert.equal(groupEdges(tradeEdges(directoryRows({...allFilters,q:'盒马'}).filtered),'down').length,3)
  assert.equal(graphPages(trades.filter(e=>e.supplier.id==='longsheng'),false).length,5)
  assert.equal(productLabel(inspection.find(e=>e.target.name==='景鸿优选超市')!), '潮州咸菜、酸豆角')
})

test('an explicit intermediary may link to a separate purchase only in scope, never inferred from transitivity', () => {
  const group = trades.filter(e => e.supplier.id === 'fengshi')
  const branches = graphPages(group,false).flat()
  const restaurant = group.find(e=>e.target.name.includes('那拉提'))!
  const hub = branches.find(b=>b.leaves.includes(restaurant))!.middle!
  assert.equal(hub.target.full,'新郑市小邓蔬菜店')
  assert.equal(hub.when,'2025.09.03')
  assert.equal(restaurant.when,'2025.09.04')
  assert.equal(branches.find(b=>b.middle?.target.name.includes('丹尼斯'))?.leaves.length,2)
  assert.equal(graphPages([restaurant],false)[0][0].middle,undefined)
  assert.equal(graphPages([restaurant,{...hub,product:'其他'}],false)[0][0].middle,undefined)
  assert.equal(graphPages([restaurant,{...hub,supplier:trades[0].supplier}],false)[0][0].middle,undefined)
  assert.equal(graphPages([restaurant,hub],true)[0][0].middle,undefined)
  assert.equal(graphPages(inspection.filter(e=>e.supplier.id==='fengshi'),false).flat().some(b=>b.middle),false)
})

test('timeline separates repeated transactions, unknown dates and disclosures without creating extra relationships', () => {
  const timeline = timelineData(trades,defaultDirectory)
  assert.equal(timeline.total,snapshot.orders)
  assert.equal(timeline.shown.length,supplies.length)
  assert.equal(timeline.shown[0].target.name,'日照福之源食品')
  assert.equal(timeline.buckets.at(-1)?.id,'unknown')
  assert.equal(timeline.buckets.at(-1)?.items.length,snapshot.ordersWithoutDates)
  assert.ok(timeline.shown.every(e=>e.trade?.records.length===1))
  assert.equal(new Set(timeline.shown.map(e=>e.key)).size,snapshot.all)
  assert.equal(timelineData(trades,{...defaultDirectory,year:'2026'}).shown.length,snapshot.orders2026)
  assert.equal(timelineData(trades,{...defaultDirectory,axis:'published',year:'2026'}).shown.length,snapshot.published2026)
  assert.equal(timelineData(trades,{...defaultDirectory,year:'unknown'}).shown.length,snapshot.ordersWithoutDates)
  const oldest = chronology(trades,false,true).flat()
  assert.equal(oldest.at(-1)?.date,'')
  assert.ok(oldest[0].date.startsWith('2018'))
  const samples = timelineData(inspection,defaultDirectory)
  assert.equal(samples.total, upstreamSuppliers.reduce((n, s) => n + s.links.length, 0))
  assert.ok(samples.shown.every(e=>e.samples?.length===1 && (e.samples[0].test ?? e.samples[0].evidence) !== '抽检合格'))
  assert.ok(samples.published)
})

test('links preserve the direction, selection, category, time axis and valid year without private metadata', () => {
  for (const view of ['graph','columns','timeline'] as const) {
    const params = {...allFilters,view,pivot:'down' as const,focus:trades[0].key,status:'recent' as const,
      category:trades[0].supplier.category, ...(view === 'timeline' ? {axis:'published' as const,year:'2026',direction:'oldest' as const} : {})}
    assert.deepEqual(parseDirectory(directoryHash(params)),params)
    const home = parseView('#/home?mode='+view+(view==='timeline'?'&year=2026&direction=oldest':'&focus='+encodeURIComponent(inspection[0].key)))
    assert.deepEqual(parseView(viewHash(home)),home)
  }
  for (const bad of ['view=graph&pivot=unknown','view=columns&focus=bogus','view=timeline&year=1','axis=published','year=2024','category=bogus']) {
    assert.equal(parseDirectory('#/downstream?'+bad),undefined)
  }
  assert.equal(parseView('#/home?mode=graph&focus=bogus').focus,'')
})
