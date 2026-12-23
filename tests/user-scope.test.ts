import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { counts as snapshot } from './baseline.ts'
import {
  defaultDirectory, directoryRows, directoryHash, directoryReviews, supplySortDate, parseDirectory,
  directoryCsv, reviewsCsv, supplierRows, scopedRows, countBuyers, type DirectoryFilter,
} from '../src/downstream.ts'
import { inLocation, locationChoices, locationParts, locationKeys } from '../src/directoryRegions.ts'
import { timelineData, tradeEdges } from '../src/tracing.ts'
import { sampleContext, sampleRole } from '../src/sampleContext.ts'
import { reviews } from '../src/data/downstream/index.ts'
import { searchCatalog, upstreamSuppliers } from '../src/catalog.ts'

const select = (fields:Partial<DirectoryFilter>={}) => directoryRows({...defaultDirectory,...fields}).filtered
const linked = select()
const unlinked = select({scope:'unlinked'})
const all = select({scope:'all'})
const places = all.map(row=>row.latest.place)

test('the unqualified directory and legacy links default to matching lots across all representations',()=>{
  assert.equal(directoryHash(), '#/downstream')
  for (const rows of [linked, unlinked, all]) {
    const dates=rows.map(r=>supplySortDate(r.latest))
    assert.deepEqual(dates,dates.slice().sort().reverse())
  }
  for(const hash of ['#/downstream','#/downstream?scope=','#/downstream?scope=linked','#/downstream?view=graph',
    '#/downstream?view=timeline','#/downstream?view=columns','#/downstream?view=reviews']) {
    const f=parseDirectory(hash)!
    assert.equal(f.scope,'linked')
    assert.equal(directoryRows(f).filtered.length,snapshot.linked)
  }
  assert.equal(parseDirectory('#/downstream?scope=typo'),undefined)
  for (const scope of ['linked','unlinked','all','tested','handled'] as const) {
    for (const view of ['list','graph','columns','timeline','reviews'] as const) {
      const f={...defaultDirectory,scope,view}
      assert.deepEqual(parseDirectory(directoryHash(f)),f)
    }
  }
  assert.deepEqual([linked.length,countBuyers(linked),unlinked.length,all.length],[snapshot.linked,snapshot.linkedBuyers,48,snapshot.all])
  assert.deepEqual([linked,unlinked,all].map(rows=>timelineData(tradeEdges(rows),defaultDirectory).shown.length),[snapshot.linkedOrders,51,snapshot.orders])
  assert.ok(linked.every(row=>row.records.every(r=>!!r.sample)))
  assert.ok(unlinked.every(row=>row.records.every(r=>!r.sample)))
  assert.equal(linked.filter(r=>sampleRole(r)==='tested').length,snapshot.tested)
  assert.equal(linked.filter(r=>sampleRole(r)==='handled').length,snapshot.handled)
  assert.deepEqual([...linked,...unlinked].map(r=>r.key).sort(),all.map(r=>r.key).sort())
  assert.equal(select({status:'recent'}).length,snapshot.linkedRecent)
  assert.equal(select({scope:'unlinked',status:'recent'}).length,3)
})

test('search, source titles and exports never turn another order into the inspected one',()=>{
  for (const q of ['老碗会','海底捞','瑞江水果 草莓','山东龙盛食品','财报客户']) assert.equal(select({q}).length,0,q)
  assert.equal(select({q:'老碗会',scope:'unlinked'}).length,1)
  assert.equal(select({q:'瑞江水果 草莓',scope:'all'}).length,1)
  assert.ok(select({q:'苯醚甲环唑'}).some(r=>r.latest.name==='瑞江水果摊床'))
  const mixed = all.filter(r=>r.records.some(x=>x.sample)&&r.records.some(x=>!x.sample))
  assert.equal(mixed.length,3)
  for(const row of mixed) {
    const only=linked.find(r=>r.key===row.key)!
    assert.deepEqual(only.records,row.records.filter(r=>r.sample))
    assert.ok(!unlinked.some(other=>other.key===row.key))
    for(const other of row.records.filter(r=>!r.sample)) {
      assert.ok(!only.records.includes(other))
    }
  }
  const csv=directoryCsv(linked)
  assert.equal(csv.length,linked.length+1)
  assert.ok(csv.slice(1).every(r=>r[csv[0].indexOf('抽检原文')].startsWith('http')))
  assert.doesNotMatch(JSON.stringify(csv), /老碗会|秦海餐饮|前海秦海|海底捞|探鱼/)
  assert.doesNotMatch(csv.find(r=>r[1].includes('瑞江水果'))!.join(' '),/草莓|2026.01.12/)
})

test('supplier summaries are calculated inside the selected evidence scope, even for zero results',()=>{
  assert.equal(directoryReviews('').length,upstreamSuppliers.length)
  assert.equal(directoryReviews('','known').length,snapshot.linkedSuppliers)
  assert.equal(directoryReviews('','missing').length,upstreamSuppliers.length-snapshot.linkedSuppliers)
  assert.equal(directoryReviews('','known','unlinked').length,14)
  assert.equal(directoryReviews('','known','all').length,snapshot.known)
  assert.equal(supplierRows('longsheng').length,0)
  assert.equal(supplierRows('longsheng','unlinked').length,20)
  for (const scope of ['linked','tested','handled','unlinked','all'] as const) {
    const audit=reviewsCsv(reviews,scope).slice(1)
    assert.equal(audit.length,upstreamSuppliers.length)
    assert.equal(audit.reduce((sum,r)=>sum+Number(r[1]),0),scopedRows(scope).length)
    for (const row of audit) assert.equal(row.slice(2,7).reduce((sum,v)=>sum+Number(v),0),Number(row[1]))
  }
  for (const rows of [reviewsCsv(reviews),directoryReviews('')]) {
    assert.doesNotMatch(JSON.stringify(rows), /老碗会|秦海餐饮|前海秦海|海底捞|探鱼/)
  }
})

test('select a province, then a city, then a district, and skip duplicate municipality levels',()=>{
  const top=locationChoices(places,'')
  assert.ok(top.provinces.every(o=>!o.value.includes(' · ')))
  assert.equal(top.provinces.reduce((n,p)=>n+p.count,0),all.length)
  assert.equal(top.provinces.filter(o=>o.label==='广东').length,1)
  assert.deepEqual(locationChoices(places,'广东').cities.filter(c=>c.label==='深圳'),[{value:'广东 · 深圳',label:'深圳',count:2}])
  const chongqing=locationChoices(places,'重庆')
  assert.equal(chongqing.direct,true)
  assert.equal(chongqing.cities.length,0)
  assert.deepEqual(chongqing.districts.map(d=>d.label),['沙坪坝区','永川区'])
  assert.equal(locationParts('重庆 · 沙坪坝区').district,'沙坪坝区')
  assert.ok(!inLocation('重庆','重庆 · 沙坪坝区'))
  assert.ok(inLocation('重庆 · 沙坪坝区','重庆'))
  assert.deepEqual(locationKeys('河南 · 郑州 · 中原区'),['河南','河南 · 郑州','河南 · 郑州 · 中原区'])
  assert.ok(inLocation('','unknown'))
  assert.equal(locationChoices(places,'unknown').cities.length,0)
  assert.ok(!inLocation('吉林 · 吉林市 · 磐石市','吉林 · 吉林'))
  assert.equal(locationChoices(places,'河南 · 郑州').districts.filter(v=>v.label.includes('开发区')).length,1)
  assert.equal(locationChoices(places,'河南 · 郑州').districts.find(v=>v.label==='经济技术开发区')?.count,2)
  for (const region of new Set(places.flatMap(locationKeys))) {
    assert.equal(parseDirectory(directoryHash({region}))?.region,region)
    assert.equal(select({scope:'all',region}).length,places.filter(p=>inLocation(p,region)).length)
  }
  for(const q of ['广东省深圳市','广东 · 深圳','深圳市']) {
    // A full legal name may mention a city outside the sampling region.
    assert.ok(select({q}).every(r=>r.supplier.fullName.includes('深圳')||r.latest.full.includes('深圳')))
    assert.equal(select({q,scope:'unlinked'}).length,2)
  }
  assert.deepEqual(select({q:'河南省郑州市经开区'}),select({q:'河南省郑州市经济技术开发区'}))
  assert.ok(select({q:'吉林省'}).length>select({q:'吉林市'}).length)
})

test('an individual notice cannot acquire customers from another inspection of the same supplier',()=>{
  const f={...defaultDirectory,supplier:'fengshi',incident:'2024-10-18'}
  assert.deepEqual(parseDirectory(directoryHash(f)),f)
  const rows = select(f)
  assert.equal(rows.length,2)
  assert.deepEqual(rows.map(r=>r.latest.name).sort(),['全日鲜秦岭路二店','丹尼斯礼通一街分公司'].sort())
  assert.ok(rows.every(r=>sampleContext(r).examples.every(l=>l.eventDate===f.incident)))
  assert.equal(select({...f,scope:'handled'}).length,1)
  assert.equal(select({...f,scope:'tested'}).length,1)
  assert.equal(select({...f,scope:'unlinked'}).length,0)
  assert.equal(select({...f,incident:''}).length,10)
  assert.equal(parseDirectory('#/downstream?incident='+f.incident),undefined)
  assert.equal(parseDirectory('#/downstream?incident='+f.incident+'&supplier=longsheng'),undefined)
  assert.equal(parseDirectory('#/downstream?incident=invalid&supplier=fengshi'),undefined)
  const catalog=searchCatalog('秦岭路二店','', 'latest')
  assert.equal(catalog.found.find(r=>r.supplier.id==='fengshi')!.event.date,f.incident)
})
