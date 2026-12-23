import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { audit, snapshot } from '../scripts/data/snapshot.ts'
import { reviewedOn, suppliers } from '../src/data/index.ts'
import { isSampleLink } from '../src/data/schema.ts'
import { assaysFor, excess, comparison } from '../src/health/assays.ts'
import { atlasItems } from '../src/atlas.ts'
import { peersFor } from '../src/health/peers.ts'
import { readSample, type Sample } from '../src/health/registry.ts'
import { profileFor } from '../src/health/profiles.ts'

test('two papayas, one project and limit, two exposure concentrations but the same project grade', () => {
  const { rows, summary } = audit()
  const sampleTotal = suppliers.flatMap(s => s.links.filter(isSampleLink)).length
  assert.equal(summary.reviewedOn, reviewedOn)
  assert.equal(summary.samples, sampleTotal)
  assert.ok(summary.samples >= 2498)
  assert.ok(summary.items >= 2854)
  assert.equal(summary.reported + summary.missing, summary.items)
  assert.ok(summary.comparableItems >= 978)
  assert.ok(summary.comparableSamples >= 913)
  const cases = rows.filter(r => r.item === '木瓜' && r.project === '噻虫胺' &&
    ['r-b3e29104ce82','r-7950161c4bb8'].includes(r.id))
  assert.deepEqual(cases.map(r => [r.reading, r.standard, r.ratio, r.percent, r.grade]).sort(), [
    ['0.011mg/kg','≤0.01mg/kg','1.1','10','需留意'], ['0.14mg/kg','≤0.01mg/kg','14','1300','需留意'],
  ])
  assert.ok(rows.filter(r => /µ/.test(r.reading+r.standard) && r.ratio).length >= 36)
  for (const row of rows) {
    assert.equal(!!row.text, !!row.ratio)
    assert.equal(!!row.ratio, !!row.percent)
    assert.equal(!!row.reason, !row.text)
  }
  const samples = snapshot().samples
  assert.equal(new Set(samples.map(s => s.id)).size, samples.length)
  assert.ok(samples.every(s => s.links.includes(s.source) && s.items.length))
})

test('percentage uses exact unrounded operands and distinguishes times the limit from percent above', () => {
  assert.equal(comparison(['噻虫胺','0.011mg/kg','≤0.01mg/kg']), '实测为上限的 1.1 倍，高出 10%')
  assert.equal(comparison(['噻虫胺','0.11mg/kg','≤0.01mg/kg']), '实测为上限的 11 倍，高出 1000%')
  assert.equal(comparison(['噻虫胺','0.1mg/kg','≤0.01mg/kg']), '实测为上限的 10 倍，高出 900%')
  assert.equal(comparison(['A','1.001mg/kg','≤1mg/kg']), '实测为上限的 1.001 倍，高出 0.1%')
  assert.equal(comparison(['A','5µg/kg','≤3μg/kg']), '实测约为上限的 1.67 倍，高出约 66.67%')
  assert.equal(excess(['A','5μg/kg','≤3µg/kg']).percent,'66.6667')
  assert.equal(excess(['A','1.005mg/kg','≤1mg/kg']).percent,'0.5')
  assert.equal(excess(['A','0.3mg/kg','≤0.1mg/kg']).ratio,'3')
  assert.equal(profileFor(['噻虫胺','0.011mg/kg','≤0.01mg/kg']),profileFor(['噻虫胺','0.11mg/kg','≤0.01mg/kg']))
})

test('missing, qualitative, ambiguous and label-only outcomes never acquire fabricated ratios', () => {
  for (const [v, limit] of [
    ['4mg/kg','≤1μg/kg'], ['检出','不得检出'], ['<2g/kg','≤1g/kg'], ['2mg/kg','≤0mg/kg'],
    ['0.8mg/kg','≤0.8mg/kg'],['0.8mg/kg','≥0.9mg/kg'], ['2mg/kg','≤1mg/kg（明示）'],
    ['2；3CFU/g','n=2,c=1,m=0'], ['2mg/kg；4mg/kg','≤1mg/kg'], ['0.1mg/kg','0~0.01mg/kg'],
  ]) assert.equal(excess(['A',v,limit]).ratio,'')
  assert.equal(excess(['A']).reason,'未收录结果')
  assert.equal(excess(['A','0.5g/kg','≤0.45g/kg','≤0.1g/kg','both']).ratio,'')
})

test('peer panels compare exact food names, categories, compounds and limits only', () => {
  let total = 0
  const groups = new Set()
  for (const sample of atlasItems().filter((r):r is Sample => isSampleLink(r.link))) {
    for (const assay of assaysFor(sample.link)) {
      const peers = peersFor(sample, assay)
      if (!peers.length) continue
      groups.add(peers)
      total++
      assert.ok(peers.length > 1)
      assert.equal(new Set(peers.map(p => p.sample.id)).size, peers.length)
      assert.equal(peers.filter(row => row.sample.id === sample.id).length,1)
      for (const [index, peer] of peers.entries()) {
        assert.ok(peer.amount > 0 && (!index || peer.amount >= peers[index-1].amount))
        assert.equal(peer.sample.link.item,sample.link.item)
        assert.equal(peer.sample.category,sample.category)
        const match=assaysFor(peer.sample.link).find(a=>a[0]===assay[0] && a[1]===peer.reading)
        assert.ok(match)
        assert.equal(match[2]?.replaceAll('µ','μ'),assay[2]?.replaceAll('µ','μ'))
        assert.equal(excess(match).multiple,peer.multiple)
        assert.ok(peer.multiple)
      }
    }
  }
  assert.ok(total >= 249)
  assert.ok(groups.size >= 79)
  const papaya=readSample('#/health/r-b3e29104ce82')!
  const cohort=peersFor(papaya,assaysFor(papaya.link)[0])
  assert.ok(cohort.length >= 13)
  assert.equal(cohort[0].multiple,'1.1')
  assert.ok(Number(cohort.at(-1)?.multiple) >= 14)
  assert.deepEqual(peersFor(papaya,['噻虫胺','0.011mg/kg','≤0.02mg/kg']),[])
  assert.deepEqual(peersFor(papaya,['噻虫嗪','0.011mg/kg','≤0.01mg/kg']),[])
  assert.deepEqual(peersFor(papaya,['噻虫胺','0.2mg/kg','≤0.01mg/kg']),[])
})
