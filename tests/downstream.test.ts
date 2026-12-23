import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { counts as snapshot } from './baseline.ts'
import { serializeCatalog } from '../scripts/serializeCatalog.ts'
import * as samples from '../src/data/index.ts'
import * as business from '../src/data/downstream/index.ts'
import { reviewedOn } from '../src/data/index.ts'
import { reviews, supplies } from '../src/data/downstream/index.ts'
import { activeCount, byUpstream, countBuyers, covered, defaultDirectory, directoryCsv, directoryHash,
  directoryRows, directoryReviews, groupSupplies, parseDirectory, relationships, reviewsCsv, statusAt, whenLabel,
  type DirectoryFilter } from '../src/downstream.ts'
import { csvText } from '../src/merchantCsv.ts'
import { entities, outlets, upstreamSuppliers } from '../src/catalog.ts'

const select = (filter: Partial<DirectoryFilter>) => directoryRows({ ...defaultDirectory, scope:'all', ...filter }).filtered

test('the dated supplier audit covers all sampled upstream entities, including negative findings', () => {
  assert.equal(reviews.length, upstreamSuppliers.length)
  assert.ok(reviews.length >= snapshot.suppliers)
  assert.deepEqual(reviews.map(c => c.id), upstreamSuppliers.map(s => s.id))
  assert.equal(covered, snapshot.known)
  assert.equal(relationships.length, snapshot.all)
  assert.equal(countBuyers(relationships), snapshot.buyers)
  assert.equal(activeCount, 0)
  for (const c of reviews) {
    assert.ok(c.summary.trim().length >= 20)
    assert.ok(c.urls.length && c.urls.every(u => new URL(u).protocol === 'https:'))
    assert.equal(c.urls.length, new Set(c.urls).size)
    assert.ok(byUpstream.has(c.id))
  }
  assert.equal(select({ supplier: 'qiming' }).length, 0)
  assert.equal(select({ q: '大福来' }).length, 0)
  assert.ok(outlets.size >= snapshot.shops)
  assert.ok(![...entities.values()].some(e => e.name === '海底捞'))
  assert.doesNotMatch(JSON.stringify(supplies), /抽检合格|深圳大福来|DBJ26440300003772161|黑胡椒粉/)
})

test('all downstream facts have auditable locators, with no date substitution or ongoing supply inferred by recency', () => {
  for (const item of supplies) {
    assert.ok(item.name && item.full && item.product && item.note && item.refs.length)
    assert.equal(item.when === '', item.timing === 'unknown', item.name)
    if (item.timing === 'unknown') assert.equal(whenLabel(item), '日期未披露')
    if (item.timing === 'trade') assert.match(item.when, /^\d{4}(-\d\d(-\d\d)?)?$/)
    if (item.timing === 'statement') assert.match(item.when, /^\d{4}-\d\d-\d\d$/)
    if (item.context?.startsWith('混合日期栏')) assert.equal(item.timing, 'unknown')
    if (item.state === 'current') assert.equal(item.activeOn, reviewedOn)
    const last = item.when.split('/').at(-1)!.replace('-H1', '-06-30')
    assert.ok(last <= reviewedOn)
    for (const r of item.refs) {
      assert.equal(new URL(r.url).protocol, 'https:')
      assert.ok(r.title && r.publisher && r.locator, item.full)
      assert.match(r.date, /^\d{4}-\d{2}(-\d\d)?$/)
      assert.ok(r.date <= reviewedOn)
    }
    if (last) assert.ok(last <= item.refs[0].date, item.full)
  }
  const fresh = { ...supplies[0], timing: 'trade' as const, when: reviewedOn }
  assert.equal(statusAt(fresh, reviewedOn), 'recent')
  // Only a specifically verified date can make a current row.
  const verified = { ...fresh, state: 'current' as const, activeOn: reviewedOn }
  assert.equal(statusAt(verified, reviewedOn), 'current')
  assert.equal(statusAt(verified, '2026-12-24'), 'recent')
  assert.equal(statusAt({ ...verified, activeOn: undefined }, reviewedOn), 'recent')
  assert.equal(groupSupplies([fresh, supplies[0]])[0].latest.when, reviewedOn)
})

test('evidence types, intermediary paths and scope stay distinct', () => {
  const hema = select({ supplier: 'longsheng', q: '盒马' })[0].latest
  assert.equal(whenLabel(hema), '2026 年上半年')
  assert.equal(hema.refs[0].date, '2026-08-10')
  assert.ok(hema.refs[0].url.endsWith('#page=69'))
  assert.equal(hema.timing, 'report')
  const statement = select({ q: '海底捞' })[0].latest
  assert.equal(statement.when, '2026-05-13')
  assert.equal(statement.timing, 'statement')
  assert.equal(statement.state, 'history')
  const answer = select({ q: '永辉 双楠' })[0].latest
  assert.equal(answer.when, '2018-12-05')
  assert.equal(answer.refs[0].date, '2018-12-06')
  assert.equal(select({ supplier: 'qiaogeng', q: '盒马' }).length, 1)
  assert.equal(select({ q: '大润发 江汉' })[0].latest.when, '')
  assert.equal(select({ q: '宏康' })[0].latest.when, '2026-10')
  assert.equal(select({ q: '临沂宝利' })[0].latest.when, '2026-09-26')
  assert.equal(select({ q: '福之源' })[0].latest.when, '2026-08-18/2026-12-01')
  assert.equal(select({ q: '祥云彩旺' })[0].latest.when, '')
  assert.equal(select({ q: '祥云彩旺' })[0].latest.via, '未具名批发商')
  assert.equal(select({ q: '那拉提' })[0].latest.via, '新郑市小邓蔬菜店')
  assert.equal(select({ q: '那拉提' })[0].latest.when, '2025-09-04')
  assert.equal(select({ q: '长椿路二店' })[0].latest.state, 'ended')
  assert.equal(select({ q: '长椿路二店' })[0].latest.when, '2024-08-13')
  assert.equal(select({ q: '瑞江水果' })[0].records.length, 5)
  assert.equal(select({ q: '瑞江水果' })[0].latest.when, '2026-01-12')
  assert.equal(select({ q: '丹尼斯礼通一街' }).find(x => x.latest.name.startsWith('丹尼斯'))!.records.length, 2)
  assert.equal(select({ q: '德惠 华丽' })[0].latest.when, '')
  assert.ok(select({ q:'季小强' })[0].latest.refs[0].locator.includes('第 2 项'))
  assert.equal(select({ q: '季小强' })[0].latest.when, '2022-10-26')
  assert.equal(select({ q:'世纪联华', supplier:'yn-qichun' }).length, 2)
  assert.ok(select({ supplier:'yn-qichun' }).every(r => !r.latest.when))
})

test('search, area, type, status, sorting and links preserve scope', () => {
  const f: DirectoryFilter = { ...defaultDirectory, supplier: 'fengshi', status:'history', kind:'餐饮', region:'河南 · 郑州', q:'小邓 姜', sort:'customer' }
  assert.deepEqual(parseDirectory(directoryHash(f)), f)
  assert.deepEqual(select(f).map(r => r.latest.name), ['那拉提西域餐饮店'])
  assert.deepEqual(select({kind:'餐饮',status:'current'}), [])
  assert.ok(select({kind:'商超'}).every(r => r.latest.kind === '商超'))
  assert.equal(select({timing:'trade'}).length, snapshot.dated)
  assert.equal(select({timing:'report'}).length, 20)
  assert.equal(select({timing:'statement'}).length, 6)
  assert.equal(select({timing:'unknown'}).length, snapshot.notDated)
  assert.equal(select({timing:'window'}).length, 1)
  assert.ok(select({timing:'trade'}).every(r => r.latest.when && r.latest.timing === 'trade'))
  assert.equal(select({status:'ended'}).length, snapshot.closed)
  assert.equal(select({status:'history'}).length, snapshot.history)
  assert.equal(select({status:'recent'}).length, snapshot.recent)
  assert.equal(select({status:'uncertain'}).length, snapshot.uncertain)
  assert.equal(select({sort:'latest'}).at(-1)?.latest.when, '')
  assert.ok(select({region:'unknown'}).every(r => !r.latest.place))
  assert.equal(select({q:'海底捞',region:'上海'}).length,0)
  assert.equal(select({sort:'published'})[0].latest.refs[0].date, '2026-12-17')
  assert.equal(directoryReviews('', 'missing','all').length, upstreamSuppliers.length - snapshot.known)
  assert.equal(directoryReviews('', 'known','all').length, snapshot.known)
  assert.equal(directoryReviews('巧耕', 'missing','all').length, 0)
  assert.equal(parseDirectory(directoryHash({view:'reviews', coverage:'known'}))?.coverage,'known')
  assert.equal(parseDirectory(directoryHash({q:'面包?姜'}))?.q,'面包?姜')
  for (const bad of ['timing=all','view=reviews&timing=trade','coverage=known','view=reviews&status=current','view=reviews&coverage=abc','q=x&q=y','status=all','supplier=nope','sort=__proto__','kind=x','state=current','region=???','view=no']) {
    assert.equal(parseDirectory('#/downstream?' + bad), undefined)
  }
})

test('each CSV row is one distinct relationship or one supplier and carries its scope and source', () => {
  const csv = directoryCsv(relationships)
  assert.equal(csv.length, relationships.length + 1)
  assert.equal(new Set(csv.map(row => row.length)).size, 1)
  assert.ok(csv.slice(1).every(r => r[15].startsWith('https://') && r[csv[0].indexOf('核查说明')]?.includes(reviewedOn)))
  const one = csvText(directoryCsv(select({q:'海底捞'})))
  assert.match(one,/客家水咸菜/)
  assert.match(one,/历史供货/)
  assert.match(one,/www.xunwu.gov.cn/)
  assert.doesNotMatch(one,/拉黑|个人标记|探鱼|抽检合格/)
  const reviewRows = reviewsCsv(reviews,'all')
  assert.equal(reviewRows.find(r => r[0] === '福州齐明食品有限公司')!.at(-1), '未确认下游')
  const order = directoryCsv(select({q: '瑞江 橙子'}))[1]
  assert.equal(order[csv[0].indexOf('商品或记录范围')], '橙子')
  assert.equal(order[csv[0].indexOf('同一关系的其他记录')], '')
  assert.equal(select({q:'瑞江 草莓 橙子'}).length,0)
  assert.equal(select({q:'瑞江 草莓'})[0].records[0].sample,undefined)
  for (const {supplier,latest} of relationships) {
    const buyers = reviewRows.find(row => row[0] === supplier.fullName)!.at(-1)!
    assert.ok(buyers.includes(latest.full) && buyers.includes(whenLabel(latest)))
  }
  assert.equal(csvText(reviewsCsv(reviews,'all')).trim().split('\r\n').length,reviews.length+1)
  assert.equal(csvText([['=HYPERLINK("x")']]), '\uFEFF"\'=HYPERLINK(""x"")"\r\n')
})

test('bundled catalogue data and source projections are identical across both directories', async () => {
  for (const data of [samples, business]) {
    const js = serializeCatalog(data)
    const built = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
    assert.deepEqual({ ...built }, JSON.parse(JSON.stringify(data)))
    assert.doesNotMatch(js, /DBJ26440300003772161|深圳大福来|黑胡椒粉/)
  }
})
