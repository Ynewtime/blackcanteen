import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { counts as snapshot } from './baseline.ts'
import { index, searchCatalog } from '../src/catalog.ts'
import { intermediaries } from '../src/data/index.ts'
import { supplies } from '../src/data/downstream/index.ts'
import { defaultDirectory, directoryCsv, directoryHash, directoryRows, parseDirectory, relationships, type DirectoryFilter } from '../src/downstream.ts'
import { sampleContext, sampleRole } from '../src/sampleContext.ts'
import { timelineData, tradeEdges } from '../src/tracing.ts'

const select = (f:Partial<DirectoryFilter>) => directoryRows({...defaultDirectory, scope:'all', ...f}).filtered

test('Shenzhen Qin Hai is a disclosed customer, not the tested business or an identified recipient of the seasoning', () => {
  const filter = { region:'广东 · 深圳', supplier:'longsheng' }
  const customers = select(filter)
  assert.equal(customers.length, 2)
  assert.equal(select({...filter, scope:'linked'}).length, 0)
  const [row] = select({q:'老碗会'})
  assert.equal(row.latest.full, '深圳秦海餐饮管理有限公司')
  assert.deepEqual(row.latest.sale, {amount:'6,895,695.41',brand:'老碗会'})
  assert.equal(row.latest.product, '品项未披露')
  assert.match(row.latest.refs[0].url, /AN202604151821237357_1.pdf#page=10$/)
  const c = sampleContext(row)
  assert.equal(c.role, 'unlinked')
  assert.equal(c.unit, '深圳市禾承达供应链有限公司')
  assert.equal(c.title, '五香粉二氧化硫残留量不合格')
  assert.equal(c.sample.sampleId, 'DBJ25440300003758589')
  assert.ok(c.sample.sources.some(s => s.url.endsWith('/12558203.xlsx')))
  assert.match(c.text, /不能据此认定深圳秦海餐饮或老碗会门店收到了这批五香粉/)
  assert.equal(customers.find(r=>r!==row)?.latest?.sale?.brand, undefined)
  assert.ok(supplies.filter(s=>s.sale).every(s=>!s.sample && s.timing==='report'))
  for (const name of ['老碗会','深圳秦海','前海秦海']) assert.equal(searchCatalog(name,'','latest').partners.length,0)
  const [header, record] = directoryCsv([row])
  assert.equal(header.length, record.length)
  assert.equal(record[header.indexOf('实际受检单位')], c.unit)
  assert.equal(record[header.indexOf('关联说明')], c.text)
  assert.match(record[header.indexOf('抽检原文定位')], /3502.*DBJ25440300003758589/)
  assert.ok(record[header.indexOf('原文链接')].endsWith('#page=10'))
})

test('every explicit link references exactly one failed sample with a shared source and the right party', () => {
  for (const item of supplies) {
    if (!item.sample) continue
    const ref = item.sample
    const supplier = index.get(item.id)!
    const cases = supplier.links.filter(s=>s.eventDate===ref.date && s.target.id===ref.target && (!ref.rowId || ref.rowId===s.rowId))
    assert.equal(cases.length,1,item.full)
    const [sample] = cases
    assert.equal(sample.test ?? sample.evidence,'抽检不合格')
    assert.ok(sample.sources.some(s=>item.refs.some(r=>r.url===s.url)), item.full)
    const tested = sample.target.fullName || sample.target.name
    if (ref.role === 'tested') assert.equal(item.full, tested)
    else {
      assert.notEqual(item.full,tested)
      assert.ok(sample.note.includes(item.full) || sample.via?.some(id =>
        (intermediaries[id].fullName || intermediaries[id].name) === item.full), item.full)
    }
  }
})

test('batch filters partition relations by actual role, time lines and links preserve their scope', () => {
  const seen = new Set<string>()
  for (const [scope,count,n] of [['tested',snapshot.tested,snapshot.testedOrders],['handled',snapshot.handled,snapshot.handledOrders],['unlinked',48,51],['linked',snapshot.linked,snapshot.linkedOrders]] as const) {
    const options = {...defaultDirectory, scope}
    assert.deepEqual(parseDirectory(directoryHash(options)),options)
    const rows = select(options)
    assert.equal(rows.length,count)
    assert.equal(timelineData(tradeEdges(rows),options).total,n)
    for (const row of rows) {
      if (scope==='linked') assert.ok(row.records.every(r=>r.sample))
      else {
        assert.equal(seen.has(row.key),false)
        seen.add(row.key)
        assert.equal(sampleRole(row),scope)
      }
    }
  }
  assert.equal(seen.size, relationships.length)
  for (const bad of ['scope=__proto__','scope=typo','scope=linked&view=reviews&status=history','scope=tested&scope=handled']) {
    assert.equal(parseDirectory('#/downstream?'+bad), undefined)
  }
})

test('the inspected order is shown on the graph independently of the newest order, even on the same day', () => {
  const [row] = select({q:'瑞江水果'})
  const [edge] = tradeEdges([row])
  assert.equal(row.latest.product,'草莓')
  assert.equal(row.latest.when,'2026-01-12')
  assert.equal(edge.product,'橙子')
  assert.equal(edge.record?.when,'2026-01-05')
  assert.equal(edge.record?.sample?.role,'tested')
  assert.equal(edge.count,5)
  const only = select({q:'瑞江水果',scope:'linked'})
  assert.deepEqual(only[0].records,[edge.record])
  assert.equal(select({q:'瑞江水果',scope:'unlinked'}).length,0)
  const entries = timelineData([edge],defaultDirectory).shown
  assert.deepEqual(entries.map(e=>e.record?.sample?.role??'-'), ['-','-','-','-','tested'])
  const same = select({q:'江有富'})[0]
  assert.equal(same.records.length,8)
  assert.deepEqual(same.records.filter(r=>r.sample).map(r=>r.product),['姜'])
  assert.equal(same.records.find(r=>r.product==='鲜姜')?.sample,undefined)
  const pair = select({q:'草根儿便利店'})[0]
  assert.match(sampleContext(pair).title,/黄豆芽.*绿豆芽/)
})

test('different products on notices from the same date retain their own tests and sources', () => {
  const [a] = select({q:'丹尼斯新郑玉前路'})
  const [b] = select({q:'全日鲜龙湖泰山'})
  assert.equal(a.supplier.id, b.supplier.id)
  assert.equal(a.latest.sample?.date, b.latest.sample?.date)
  assert.equal(sampleContext(a).title,'生姜噻虫胺不合格')
  assert.equal(sampleContext(b).title,'黄瓜噻虫嗪不合格')
  assert.notEqual(a.latest.refs[0].url,b.latest.refs[0].url)
  assert.ok(!searchCatalog('黄瓜','','latest').partners.some(p=>p.name.includes('玉前路')))
  assert.ok(!searchCatalog('噻虫胺','','latest').partners.some(p=>p.name.includes('龙湖泰山')))
})
