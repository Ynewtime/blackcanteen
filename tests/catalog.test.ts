import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewedOn, suppliers } from '../src/data/index.ts'
import { connectedTo, entities, findReports, index, matches, namesOf, nextSteps, normalized, outlets, recommendedSide, reports, searchCatalog, sourcesOf } from '../src/catalog.ts'

const find = (q: string) => searchCatalog(q, '', 'curated')

test('stable ids, dated events, named downstream parties, no duplicate or orphaned edges', () => {
  assert.equal(index.size, suppliers.length)
  const seen = new Map<string, string>()
  for (const supplier of suppliers) {
    assert.ok(/^[a-z0-9-]+$/.test(supplier.id))
    assert.equal(supplier.links.length, new Set(supplier.links.map(l => l.target.id)).size)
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
      const via = link.via ?? []
      assert.equal(new Set(via).size, via.length)
      for (const id of via) {
        assert.ok(id !== link.target.id && supplier.links.some(l => l.target.id === id))
      }
      assert.ok(link.period && link.item && link.note)
      assert.ok(outlets.get(link.target.id)?.incoming.some(e => e.supplier === supplier))
    }
  }
})

test('all claims have sources, references are deduplicated and use dated HTTPS links', () => {
  for (const s of suppliers) {
    const unique = sourcesOf(s)
    assert.equal(new Set(unique.map(ref => ref.url)).size, unique.length)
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
  assert.deepEqual(find('北京 福润').partners.map(p => p.id), ['xiangyun', 'linfeng', 'longyang'])
  assert.equal(find('北京龙洋腾胜鲜肉店').found[0].supplier.id, 'furun')
  assert.equal(find('龙洋腾胜').found[0].event.date, '2023-09-01')
  assert.deepEqual(find('兽药残留').partners.map(p => p.id), ['longyang'])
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
  assert.equal(searchCatalog('', '水产海鲜', 'latest').found.length, 3)
  const latest = searchCatalog('', '', 'latest').found.map(r => r.supplier.events[0].date)
  assert.deepEqual(latest, latest.toSorted().reverse())
  const lengths = searchCatalog('', '', 'links').found.map(r => r.supplier.links.length)
  assert.deepEqual(lengths, lengths.toSorted((a,b) => b - a))
  assert.deepEqual(find('').found.map(s => s.supplier), suppliers)
  assert.equal(findReports('福润', '调查中').length, 1)
  assert.equal(findReports('华康', '调查中').length, 1)
  assert.equal(findReports('', '').length, reports.length)
  assert.equal(findReports('福润', '抽检不合格')[0].event.date, '2023-09-01')
})
