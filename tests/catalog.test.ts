import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { catalogDate, intermediaries, retiredIds, suppliers } from '../src/data/index.ts'
import { isAutoLink, isCaseEvent, isSampleLink } from '../src/data/schema.ts'
import { sourceSuppliers } from '../src/data/source.ts'
import { parseView, viewHash } from '../src/viewLink.ts'
import { merchantCsv } from '../src/merchantCsv.ts'
import { byMerchant, hasTrade, noFilters, recordDate, connectedTo, entities, findReports, index, matches, namesOf, normalized, outlets, recommendedSide, reports, searchCatalog, sourcesOf, upstreamSuppliers } from '../src/catalog.ts'

import { suppliers as initial } from '../src/data/legacy.ts'
import { counts } from './baseline.ts'
const initialIds = new Set(initial.flatMap(s => [s.id, ...s.links.map(l=>l.target.id)]))
const find = (q: string) => searchCatalog(q, '', 'curated')

test('stable ids, dated events, named downstream parties, no duplicate or orphaned edges', () => {
  assert.equal(index.size, suppliers.length)
  const seen = new Map<string, string>()
  for (const supplier of suppliers) {
    assert.ok(/^[a-z0-9-]+$/.test(supplier.id))
    assert.equal(supplier.links.length, new Set(supplier.links.map(l => [l.target.id, l.sampleId || [l.period, l.item, l.locator].join('/')].join('/'))).size)
    assert.equal(supplier.events.length, new Set(supplier.events.map(e => e.date)).size)
    const dates = supplier.events.map(event => event.date)
    assert.deepEqual(dates, dates.toSorted().reverse())
    for (const date of dates) {
      assert.equal(new Date(date).toISOString().slice(0, 10), date)
      assert.ok(date <= catalogDate)
    }
    for (const entry of [supplier, ...supplier.links.map(l => l.target)]) {
      assert.match(entry.id, /^[a-z0-9-]+$/)
      assert.equal(entities.get(entry.id)?.name, entry.name)
      if (seen.has(entry.id)) assert.equal(seen.get(entry.id), entry.fullName ?? entry.name)
      seen.set(entry.id, entry.fullName ?? entry.name)
    }
    for (const link of supplier.links) {
      assert.notEqual(link.target.id, supplier.id)
      if (link.eventDate) assert.ok(dates.includes(link.eventDate))
      assert.match(recordDate(link), /^\d{4}-\d{2}(-\d{2})?$/)
      if (link.test) assert.ok(hasTrade(link))
      assert.notEqual(link.test ?? link.evidence, '抽检合格')
      assert.ok(link.eventDate)
      const via = link.via ?? []
      assert.equal(new Set(via).size, via.length)
      for (const id of via) {
        assert.notEqual(id, link.target.id)
        assert.ok(intermediaries[id]?.name)
      }
      assert.ok(link.period && link.item && link.note)
      assert.ok(outlets.get(link.target.id)?.incoming.some(e => e.supplier === supplier))
    }
  }
})

test('all claims have sources, references are deduplicated and use dated HTTPS links', () => {
  for (const s of suppliers) {
    const unique = sourcesOf(s)
    assert.equal(new Set(unique.map(ref => ref.url.split('#')[0])).size, unique.length)
    for (const record of [...s.events, ...s.links]) {
      assert.ok(record.sources.length)
      for (const source of record.sources) {
        assert.ok(source.publisher && source.title && source.date <= catalogDate)
        const url = new URL(source.url)
        assert.equal(url.protocol, 'https:')
        assert.ok(!url.username && !url.password)
        assert.ok(!source.url.includes('turn0search'))
      }
    }
  }
})
test('public material includes failed samples, major enforcement cases and risk leads, while excluding passing-only lots', () => {
  const expectedFailed = sourceSuppliers.flatMap(s => s.links.filter(l => (l.test ?? l.evidence) === '抽检不合格'))
  assert.equal(initial.flatMap(s => s.links.filter(isSampleLink)).length, expectedFailed.length)
  assert.equal(expectedFailed.length, 68)
  assert.equal(initial.flatMap(s => s.links.filter(l => !isSampleLink(l))).length, 21)
  assert.equal(initial.length, 63)
  assert.ok(outlets.size >= counts.shops)
  assert.ok(upstreamSuppliers.length >= counts.suppliers)
  assert.ok(reports.length >= counts.reports)
  assert.ok(suppliers.flatMap(s => s.links.filter(isAutoLink)).length >= counts.autoMin)
  for (const { supplier, event } of reports) {
    assert.ok(supplier.links.some(l => l.eventDate === event.date) || isCaseEvent(event))
  }
  assert.equal(findReports('', '已处罚').length, reports.filter(r=>r.event.status==='已处罚').length)
  assert.equal(findReports('', '挂牌督办').length, reports.filter(r=>r.event.status==='挂牌督办').length)
  assert.ok(findReports('', '挂牌督办').some(r => r.supplier.id === 'furun'))
  assert.ok(findReports('', '挂牌督办').some(r => r.supplier.id === 'huakang'))
  assert.equal(findReports('', '抽检不合格').length, reports.filter(r => r.event.status === '抽检不合格').length)
  assert.equal(findReports('', '调查中').length, reports.filter(r=>r.event.status==='调查中').length)
  assert.ok(!JSON.stringify(suppliers).match(/抽检合格|大福来|林凤御味|月娥肉摊/))
  assert.ok(!find('梅鱼干').partners.some(p=>p.id==='pt-runde'))
  assert.ok(retiredIds.every(id => !entities.has(id)))
})

test('Longgang includes original and newly sampled merchants, excluding passing-only samples', () => {
  const result = find('龙岗区')
  assert.equal(result.found.filter(r=>initialIds.has(r.supplier.id)).length, 3)
  assert.ok(result.partners.length >= counts.longgang)
  assert.ok(result.partners.every(p=>p.place?.district==='龙岗区'))
  assert.deepEqual(new Set(result.partners.filter(p=>initialIds.has(p.id)).map(p => p.name)), new Set(['平湖鑫瀜港批发商行','宏佰时尚百货','禾承达供应链']))
  const producer = index.get('longsheng')!
  assert.equal(producer.links.length, 1)
  assert.equal(producer.links[0].sampleId, 'DBJ25440300003758589')
  for (const term of ['大福来', 'DBJ26440300003772161', '黑胡椒粉', '深圳为茶食品', '月娥肉摊', '林凤御味']) {
    assert.deepEqual(find(term).partners, [], term)
    assert.deepEqual(find(term).found, [], term)
    assert.deepEqual(findReports(term, ''), [], term)
  }
  assert.ok(find('鲜姜').partners.every(p=>!initialIds.has(p.id) && p.incoming.every(l=>(l.test ?? l.evidence)==='抽检不合格')))
  assert.equal(connectedTo('sz-26440300003772161').length, 0)
  assert.deepEqual(connectedTo('longsheng').map(x=>x.name), ['禾承达供应链'])
})

test('broadened cases keep Dec 2026 Furun/Huakang supervision and major scandals while excluding passing-only shops', () => {
  const furun = index.get('furun')!
  assert.deepEqual(furun.events.map(e=>e.date), ['2026-12-20', '2023-09-01'])
  assert.equal(furun.events[0].status, '挂牌督办')
  assert.equal(furun.links.length, 6)
  assert.equal(furun.links.filter(isSampleLink).length, 2)
  assert.equal(furun.links.filter(l => !isSampleLink(l)).length, 4)
  assert.deepEqual(find('北京 福润').partners.map(p=>p.id).sort(), ['longyang', 'xiangyun'])
  assert.equal(find('北京龙洋腾胜鲜肉店').found[0].supplier.id, 'furun')
  assert.equal(find('DBJ23110118100237742').partners[0].incoming.length, 1)
  const huakang = index.get('huakang')!
  assert.equal(huakang.events[0].status, '挂牌督办')
  assert.equal(huakang.links.length, 0)
  assert.equal(find('哈尔滨华康').found[0].supplier.id, 'huakang')
  const cases = searchCatalog('', '', 'latest', { ...noFilters, record: 'cases' })
  for (const id of ['furun', 'huakang', 'husi', 'chaqi', 'shufuxiang', 'chuanniufu', 'tianyang', 'senang', 'jinrui', 'mingyang', 'ls-youxian']) {
    assert.ok(cases.found.some(r => r.supplier.id === id), id)
  }
  const autoView = searchCatalog('', '', 'latest', { ...noFilters, review: 'auto' })
  assert.ok(autoView.partners.flatMap(p => p.incoming).length >= counts.autoMin)
  assert.ok(autoView.partners.every(p => p.incoming.every(isAutoLink)))
  assert.ok(autoView.found.every(r => !r.supplier.retailOnly))
  const verifiedView = searchCatalog('', '', 'latest', { ...noFilters, review: 'verified' })
  assert.ok(verifiedView.partners.every(p => p.incoming.every(l => !isAutoLink(l))))
  assert.deepEqual(find('莆田润德').partners[0].incoming.map(l => l.item), ['巴浪鱼干 · 150 克/盒'])
  assert.deepEqual(find('江有富 姜').partners[0].incoming.map(l => l.item), ['姜'])
  assert.equal(find('南平建阳').partners.find(p=>initialIds.has(p.id))!.incoming.length, 1)
  assert.equal(findReports('莆田润德', '', '2026').length, 1)
  assert.equal(findReports('南平建阳', '', '2026').filter(r=>initialIds.has(r.supplier.id)).length, 0)
})

test('documented intermediaries are explanatory only, cannot become unstated failures', () => {
  const route = find('SC2025090374').partners[0]
  assert.equal(route.id, 'nalati')
  assert.deepEqual(route.incoming[0].via, ['xiaodeng'])
  assert.equal(intermediaries.xiaodeng.name, '小邓蔬菜店')
  for (const id of Object.keys(intermediaries)) {
    assert.ok(!outlets.has(id))
    assert.deepEqual(connectedTo(id), [])
    assert.ok(!connectedTo('fengshi').some(p=>p.id===id))
  }
  assert.equal(find('冯氏').partners.filter(p => initialIds.has(p.id)).length, 8)
  assert.deepEqual(find('小邓蔬菜店').partners, [])
  assert.deepEqual(connectedTo('nalati').map(p=>p.id), ['fengshi'])
  assert.ok(!connectedTo('qr-qinling').some(p=>p.id==='qr-rantun'))
  assert.ok(merchantCsv([route]).includes('新郑市小邓蔬菜店'))
})

test('search handles aliases, punctuation, initials, names, batches and cities', () => {
  assert.equal(find('ＨＥＭＡ').partners[0].id, 'hema-gz')
  assert.equal(find('GBJ25000000002630070ZX').partners[0].id, 'hema-gz')
  assert.equal(find('盒马').found[0].supplier.id, 'qiaogeng')
  assert.equal(find('福润').partners.some(p => p.id === 'longyang'), true)
  assert.equal(recommendedSide('盒马鲜生'), 'partner')
  assert.equal(recommendedSide('哈尔滨福润'), 'supplier')
  assert.equal(find('没有被收录的门店').found.length, 0)
  assert.equal(find('！！！').partners.length, 0)
  assert.equal(find(' ').found.length, upstreamSuppliers.length)
  assert.ok(matches('鲜 生', '盒马鲜生'))
  assert.equal(normalized("M C-D.ONALD’S"), 'mcdonalds')
  assert.ok(!matches('广东', ...namesOf(outlets.get('hema-gz')!)))
  assert.equal(find('生鲜').partners.some(s=>s.id==='yonghui-nj'), true)
})

test('region counts are recomputed and distinguish upstream location from the sampled store', () => {
  for (const q of ['密云','密云区','北京市密云区','北京密云区']) {
    assert.ok(find(q).partners.length >= counts.miyun)
    const furun = find(q).found.find(r=>r.supplier.id==='furun')!
    assert.equal(furun.count, 1)
    assert.equal(furun.links.length, 2)
  }
  for (const q of ['深圳', '深圳市', '广东省深圳市', '广东深圳市']) {
    assert.ok(find(q).partners.length >= counts.shenzhen)
    assert.ok(find(q).partners.every(p=>p.place?.city==='深圳'))
  }
  assert.equal(find('吉林市').partners.length, find('吉林省吉林市').partners.length)
  assert.ok(find('吉林省').partners.length>find('吉林市').partners.length)
  const from = searchCatalog('', '', 'latest', { ...noFilters, region: { scope: 'supplier', key: '黑龙江/哈尔滨' } })
  assert.deepEqual(new Set(from.found.filter(r=>initialIds.has(r.supplier.id)).map(r=>r.supplier.id)), new Set(['furun', 'huakang', 'jl-zhangjia']))
  assert.ok(from.partners.some(p=>p.place?.province==='北京'))
  assert.equal(find('林园路市场').partners.flatMap(p=>p.incoming).length, 2)
  assert.equal(find('伊通三佳超市').found.length, 2)
})

test('sorting after intersections is stable and counts unique merchants separately from samples', () => {
  assert.equal(searchCatalog('', '水产海鲜', 'latest').found.filter(r=>initialIds.has(r.supplier.id)).length, 6)
  const lengths = searchCatalog('', '', 'links').found.map(r=>byMerchant(r.supplier.links).length)
  assert.deepEqual(lengths, lengths.toSorted((a,b)=>b-a))
  const counts = searchCatalog('', '', 'records').partners.map(p=>p.incoming.length)
  assert.deepEqual(counts, counts.toSorted((a,b)=>b-a))
  for (const sort of ['latest', 'earliest'] as const) {
    const dates = searchCatalog('', '', sort).partners.map(p=>recordDate(p.incoming[0]))
    assert.deepEqual(dates, sort === 'earliest' ? dates.toSorted() : dates.toSorted().reverse())
  }
  assert.equal(searchCatalog('冯氏 姜', '', 'latest').partners.length, 6)
  assert.deepEqual(find('').found.map(s=>s.supplier), upstreamSuppliers)
})

test('trade and shop subsets, and CSV rows preserve evidence labels without passing records', () => {
  for (const [kind, n, m] of [['stores',36,39],['shops',19,21]] as const) {
    const { partners } = searchCatalog('', '', 'latest', { ...noFilters, kind, proof:'trade', record:'sampling' })
    const prior = partners.filter(p=>initialIds.has(p.id))
    assert.equal(prior.length,n)
    assert.equal(prior.flatMap(p=>p.incoming).length,m)
    assert.ok(partners.length>n)
    assert.ok(partners.every(p=>p.incoming.every(hasTrade)))
    assert.ok(merchantCsv(partners).trim().split('\r\n').slice(1).every(row=>row.includes(',"抽检不合格",')))
  }
  assert.ok(!merchantCsv(find('').partners).includes('大福来'))
  assert.equal(searchCatalog('龙岗区','','latest',{ ...noFilters, proof:'trade' }).partners.length,0)
  assert.ok(searchCatalog('龙岗区','','latest',{ ...noFilters, proof:'sampling' }).partners.length >= counts.longgang)
})

test('old shared links fail closed; explicit failed links behave as the default', () => {
  for (const param of ['proof=passed','proof=ended','proof=supply','kind=brands','partner=不可用地址']) {
    assert.equal(parseView('#/home?side=partner&'+param).unavailable, true)
  }
  const v = parseView('#/home?side=partner&partner=广东%2F深圳%2F龙岗区&proof=failed')
  assert.ok(!v.unavailable)
  assert.equal(v.filters.proof, '')
  assert.ok(searchCatalog('', '', 'latest', v.filters).partners.length >= counts.longgang)
  assert.deepEqual(parseView(viewHash(v)),v)
})
