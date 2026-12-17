import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewedOn, suppliers } from '../src/data/index.ts'
import { byMerchant, hasTrade, matchesProof, noFilters, recordDate, connectedTo, entities, findReports, index, matches, namesOf, nextSteps, normalized, outlets, recommendedSide, reports, searchCatalog, sourcesOf } from '../src/catalog.ts'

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
      assert.ok(date <= reviewedOn)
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
      if (matchesProof(link, 'passed')) assert.equal(link.eventDate, undefined)
      if (matchesProof(link, 'failed')) assert.ok(link.eventDate)
      const via = link.via ?? []
      assert.equal(new Set(via).size, via.length)
      for (const id of via) {
        assert.ok(id !== link.target.id && supplier.links.some(l => l.target.id === id && l.eventDate === link.eventDate))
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
        assert.ok(source.publisher && source.title && source.date <= reviewedOn)
        const url = new URL(source.url)
        assert.equal(url.protocol, 'https:')
        assert.ok(!url.username && !url.password)
        assert.ok(!source.url.includes('turn0search'))
      }
    }
  }
})

test('Beijing results and Shandong transactions have distinct evidence and separate dates', () => {
  const furun = index.get('furun')!
  assert.deepEqual(furun.events.map(e => e.date), ['2026-12-11', '2023-09-01'])
  assert.deepEqual(furun.links.slice(0,3).map(l => l.evidence), ['抽检合格', '抽检合格', '抽检不合格'])
  assert.equal(furun.links.filter(l => l.evidence === '交易记录').length, 3)
  assert.ok(index.get('huakang')!.links.every(l => l.evidence !== '交易记录'))
  assert.deepEqual(find('北京 福润').partners.map(p => p.id), ['xiangyun', 'linfeng', 'longyang', 'yuee', 'liulingyun', 'haitailongxing'])
  assert.equal(find('北京龙洋腾胜鲜肉店').found[0].supplier.id, 'furun')
  assert.equal(find('龙洋腾胜').found[0].event.date, '2023-09-01')
  assert.deepEqual(find('福润 兽药残留').partners.map(p => p.id), ['longyang'])
  assert.equal(findReports('龙洋腾胜', '调查中').length, 0)
  assert.equal(find('917吨').found[0].supplier.id, 'furun')
  assert.deepEqual(find('山东 福润').partners.map(p => p.id), ['hongkang', 'baoli', 'fuzhiyuan'])
  assert.equal(recommendedSide('山东'), 'partner')
})

test('search handles aliases, punctuation, initials, batches and names in both directions', () => {
  assert.equal(find('ＫＦＣ').partners[0].id, 'kfc')
  assert.deepEqual(find('kfc').found.map(s => s.supplier.id), ['husi', 'tianyang'])
  assert.equal(find("McDonald's").partners[0].id, 'mcdonalds')
  assert.equal(find('上海福喜').partners.length, 6)
  assert.equal(find('星巴克').partners[0].incoming[0].evidence, '间接供货')
  assert.equal(find('GBJ25000000002630070ZX').partners[0].id, 'hema-gz')
  assert.equal(find('盒马').found[0].supplier.id, 'qiaogeng')
  assert.equal(find('统一').found[0].supplier.id, 'jinrui')
  assert.deepEqual(find('康师傅').found.map(r => r.supplier.id), ['chaqi'])
  assert.equal(recommendedSide('麦当劳'), 'partner')
  assert.equal(recommendedSide('哈尔滨福润'), 'supplier')
  assert.equal(find('没有被收录的门店').found.length, 0)
  assert.equal(find('！！！').found.length, 0)
  assert.equal(find(' ').found.length, suppliers.length)
  assert.ok(matches('鲜 生', '盒马鲜生'))
  assert.equal(normalized("M C-D.ONALD’S"), 'mcdonalds')
})

test('ownership, product and location terms do not turn into personal name matches', () => {
  const dealer = find('九洲源食品加工厂').found[0].supplier
  assert.equal(dealer.id, 'senang')
  assert.ok(!matches('九洲源食品加工厂', ...namesOf(dealer)))
  assert.ok(!matches('山东', ...namesOf(outlets.get('hongkang')!)))
  assert.ok(!matches('百胜', ...namesOf(outlets.get('kfc')!)))
  assert.ok(matches('ＫＦＣ', ...namesOf(outlets.get('kfc')!)))
  assert.ok(find('生鲜').partners.some(s => s.id === 'yonghui-nj'))
})

test('personal warnings follow explicit intermediaries, without mixing branches or incidents', () => {
  const linked = (id: string) => connectedTo(id).map(s => s.id)
  assert.ok(linked('kfc').includes('jikaifu'))
  assert.ok(linked('yuxiang').includes('kfc'))
  assert.ok(!linked('yuxiang').includes('heinz'))
  assert.ok(!linked('kfc').includes('mcdonalds'))
  assert.ok(!linked('mingyang').includes('manshanchan'))
  assert.ok(!linked('linfeng').includes('longyang'))
  assert.deepEqual(nextSteps('yuxiang').map(p => p.id), ['yimen'])
  assert.deepEqual(nextSteps('jikaifu').map(p => p.id), ['kfc'])
  assert.deepEqual(nextSteps('kfc'), [])
})

test('follow one documented step at a time without inferring unverified transitive supply', () => {
  assert.equal(outlets.get('shufuxiang')?.incoming[0].supplier.id, 'mingyang')
  assert.equal(index.get('shufuxiang')?.links[0].target.id, 'manshanchan')
  assert.deepEqual(find('满山馋').found.map(s => s.supplier.id), ['shufuxiang'])
  assert.deepEqual(find('明扬').partners.map(s => s.id), ['shufuxiang'])
})

test('filtering, reverse chronology and sorting by number of associations are non-mutating', () => {
  assert.deepEqual(new Set(searchCatalog('', '水产海鲜', 'latest').found.map(r => r.supplier.id)),
    new Set(['qiming', 'wujia', 'haitianxia', 'zhende', 'jl-zhengguo', 'jl-fengshun']))
  const latest = searchCatalog('', '', 'latest').found.map(r => r.supplier.events[0].date)
  assert.deepEqual(latest, latest.toSorted().reverse())
  const lengths = searchCatalog('', '', 'links').found.map(r => byMerchant(r.supplier.links).length)
  assert.deepEqual(lengths, lengths.toSorted((a,b) => b - a))
  assert.deepEqual(find('').found.map(s => s.supplier), suppliers)
  assert.equal(findReports('福润', '调查中').length, 1)
  assert.equal(findReports('华康', '调查中').length, 1)
  assert.equal(findReports('', '').length, reports.length)
  assert.equal(findReports('福润', '抽检不合格')[0].event.date, '2023-09-01')
})
test('geographic search matches the establishment and supports complete administrative names', () => {
  for (const q of ['密云', '密云区', '北京市密云区', '北京密云区']) {
    const result = find(q)
    assert.equal(result.partners.length, 3)
    assert.equal(result.found[0].count, 3)
    assert.equal(result.found[0].links.length, 4)
    assert.equal(result.found[0].event.date, '2023-09-01')
  }
  for (const q of ['深圳', '深圳市', '广东省深圳市', '广东深圳市']) {
    assert.ok(find(q).partners.length >= 46)
    assert.ok(find(q).partners.every(p => p.place?.city === '深圳'))
  }
  const from = searchCatalog('', '', 'latest', { ...noFilters, region: { scope: 'supplier', key: '黑龙江/哈尔滨' } })
  assert.deepEqual(new Set(from.found.map(r => r.supplier.id)), new Set(['furun', 'huakang', 'jl-zhangjia']))
  assert.ok(from.partners.some(p => p.place?.province === '山东'))
  const sold = searchCatalog('', '', 'latest', { ...noFilters, region: { scope: 'partner', key: '黑龙江/哈尔滨' } })
  assert.deepEqual(sold.partners.map(p => p.id), ['junqiu', 'zesheng'])
  assert.ok(find('华远 60号').partners.every(p => p.id === 'longyang'))
  assert.ok(find('深圳').partners.every(p => p.place))
})

test('filters intersect on one transaction, never borrow details from another store or sample', () => {
  const search = (q: string, proof: 'trade' | 'passed' | 'failed') => searchCatalog(q, '', 'latest', { ...noFilters, proof })
  assert.deepEqual(search('密云', 'trade').partners, [])
  assert.equal(search('密云', 'passed').partners.length, 2)
  assert.equal(search('密云', 'failed').partners[0].incoming.length, 2)
  assert.deepEqual(search('华远 32号', 'failed').partners, [])
  assert.equal(search('福润', 'trade').partners.length, 4)
  assert.equal(search('祥云彩旺', 'trade').partners[0].incoming[0].item, '白条肉')
  assert.equal(search('祥云彩旺', 'passed').partners[0].incoming[0].item, '猪里脊')
  assert.equal(find('DBJ23110118100237742').partners[0].incoming.length, 1)
  assert.equal(find('GBJ26000000263330354ZX').partners.length, 1)
  assert.equal(find('冯氏 姜').partners.length, 5)
  assert.equal(search('冯氏', 'trade').partners.length, 6)
  assert.equal(find('SC2025090374').partners[0].id, 'nalati')
  assert.equal(find('冯氏').partners.find(p => p.id === 'dennis-lt')?.incoming.length, 2)
  assert.deepEqual(nextSteps('xiaodeng').map(p => p.id), ['nalati'])
  assert.ok(!connectedTo('qr-qinling').some(p => p.id === 'qr-rantun'))
  assert.equal(findReports('刘玲云鲜肉店', '').length, 0)
  assert.equal(findReports('莆田润德', '', '2026').length, 1)
  assert.equal(findReports('南平建阳', '', '2026').length, 0)
})

test('multiple samples count as one business, while sorts use matching dates and records', () => {
  const sorted = searchCatalog('福润', '', 'earliest')
  assert.equal(sorted.found[0].event.date, '2023-09-01')
  assert.equal(sorted.partners[0].id, 'longyang')
  const q = searchCatalog('南平建阳', '', 'latest').partners[0]
  assert.equal(q.incoming.length, 4)
  assert.equal(q.incoming.filter(e => matchesProof(e, 'passed')).length, 3)
  assert.equal(q.incoming.filter(e => matchesProof(e, 'failed')).length, 1)
  const counts = searchCatalog('', '', 'records').partners.map(p => p.incoming.length)
  assert.deepEqual(counts, counts.toSorted((a,b) => b-a))
  for (const sort of ['latest', 'earliest'] as const) {
    const dates = searchCatalog('', '', sort).partners.map(p => recordDate(p.incoming[0]))
    assert.deepEqual(dates, sort === 'earliest' ? dates.toSorted() : dates.toSorted().reverse())
  }
  assert.deepEqual(searchCatalog('哈尔滨福润', '', 'latest', { ...noFilters, kind: 'stores' }).partners.length, 5)
})
test('receipt series preserve per-item outcomes and province/city names are unambiguous', () => {
  const province = find('吉林省').partners
  const city = find('吉林省吉林市').partners
  assert.ok(province.length > city.length && city.length > 0)
  assert.ok(city.every(p => p.place?.city === '吉林市'))
  assert.deepEqual(find('吉林').partners.map(p => p.id), province.map(p => p.id))
  assert.deepEqual(find('吉林市').partners.map(p => p.id), city.map(p => p.id))
  const market = find('林园路市场').partners
  assert.equal(market.length, 2)
  assert.equal(market.flatMap(p => p.incoming).filter(hasTrade).length, 7)
  const ginger = find('江有富 姜').partners
  assert.equal(ginger.length, 1)
  assert.deepEqual(ginger[0].incoming.map(l => l.test).sort(), ['抽检不合格', '抽检合格'])
  assert.equal(find('伊通三佳超市').found.length, 2)
  assert.equal(find('福润 采购').partners.length, 4)
  const list = searchCatalog('', '', 'latest', { ...noFilters, kind: 'stores', proof: 'trade' }).partners
  assert.equal(list.length, 37)
  assert.equal(list.reduce((n,p) => n + p.incoming.length, 0), 55)
  assert.ok(list.every(p => p.incoming.every(hasTrade)))
})
test('small shops and stalls combine fresh and local retail without inferring any purchase from a sample', () => {
  const { partners } = searchCatalog('', '', 'area', { ...noFilters, kind: 'shops', proof: 'trade' })
  const expected = [...outlets.values()].filter(p => p.place && ['生鲜门店', '零售小店', '市场摊位'].includes(p.kind) && p.incoming.some(hasTrade))
  assert.deepEqual(new Set(partners.map(p => p.id)), new Set(expected.map(p => p.id)))
  assert.ok(partners.every(p => p.incoming.every(hasTrade)))
  assert.equal(partners.length, 23)
  assert.equal(partners.flatMap(p => p.incoming).length, 40)
  assert.ok(partners.some(p => p.id === 'xiaodeng'))
  assert.ok(!partners.some(p => ['nalati', 'longyang'].includes(p.id)))
})
