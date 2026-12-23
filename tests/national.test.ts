import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { additionalSuppliers, additionalSupplies } from '../src/data/national.ts'
import { catalogDate, suppliers } from '../src/data/index.ts'
import { isAutoLink, isCaseEvent, isSampleLink } from '../src/data/schema.ts'
import { supplies } from '../src/data/downstream/index.ts'
import { outlets, searchCatalog } from '../src/catalog.ts'
import { atlasItems, keyOf, mapDefaults, mapDirectory, mapHash, matchRows, matchScope, orderRows,
  parseMap, projectRows, regionOptions, threeYearsFrom, type AtlasFilter } from '../src/atlas.ts'
import { directoryHash, directoryRows, parseDirectory, statusAt } from '../src/downstream.ts'
import { counts } from './baseline.ts'
import release from '../src/data/national.json' with { type: 'json' }

const all = atlasItems()
const samples = all.filter(r=>isSampleLink(r.link))
const added = additionalSuppliers.flatMap(s=>s.links)
const verifiedAdded = added.filter(l=>!isAutoLink(l))
const rowsFor=(filter:Partial<AtlasFilter>)=>{
  const f={...mapDefaults,...filter}
  return projectRows(matchRows(all, f), f)
}

test('each new entry has an identifiable failed product, government publication and a retrievable row, page or case',()=>{
  assert.equal(verifiedAdded.length,2175)
  assert.ok(added.length>=2430)
  assert.equal(new Set(added.map(l=>l.rowId)).size,added.length)
  const ids = samples.map(r=>r.link!.sampleId).filter(Boolean)
  assert.equal(new Set(ids).size,ids.length)
  assert.equal(new Set(added.map(l=>l.target.place!.province)).size,31)
  const publications = new Set(release.sources.map(s=>s[3]))
  const documents=new Set<string>()
  for(const l of added) {
    const primary=l.sources[0]
    assert.ok(l.issue && l.locator && l.item && l.target.fullName)
    assert.equal(l.eventDate,primary.date)
    assert.ok(primary.date>='2023-12-18' && primary.date<=catalogDate)
    documents.add(primary.url)
    for(const source of l.sources.slice(1)) {
      if(publications.has(source.url)) documents.add(source.url)
    }
    const when=l.period.slice(0,10).replaceAll('.','-')
    assert.equal(new Date(when).toISOString().slice(0,10),when)
    assert.ok(when<=primary.date)
    assert.equal(l.test??l.evidence,'抽检不合格')
    assert.match(l.rowId!,/^r-[a-f0-9]+$/)
    assert.doesNotMatch(l.note,/抽检合格|尚在供货|全线不合格/)
    assert.doesNotMatch(l.target.fullName!,/被抽样单位名称|被抽样网店名称|生产商：|委托商：|进口商：/)
    for (const {url,date} of l.sources) {
      const src=new URL(url)
      assert.equal(src.protocol,'https:')
      assert.ok(src.hostname.endsWith('.gov.cn'),url)
      assert.ok(date<=catalogDate)
    }
    if(l.origin==='case') assert.ok(l.outcome && l.note.includes(l.outcome))
    else {
      assert.match(l.locator!,/第 \d+ (行|页) · 序号 \d+/)
      assert.ok(l.sources.length>=2)
      if(l.locator!.includes(' 页')) assert.match(l.sources[1].url,/#page=\d+$/)
    }
  }
  assert.deepEqual(documents,publications)
  assert.ok(documents.size>=508)
  assert.ok(added.filter(l=>l.outcome).length>=123)
  assert.equal(new Set(additionalSuppliers.map(s=>s.fullName)).size,additionalSuppliers.length)
  assert.equal(new Set(suppliers.map(s=>s.fullName)).size,suppliers.length)
  assert.equal(new Set([...outlets.values()].map(s=>s.fullName||s.name)).size,outlets.size)
})

test('label or direct retail sample alone never creates a buyer, case outcome never becomes a shipment date',()=>{
  assert.equal(verifiedAdded.filter(l=>l.origin==='label').length,1636)
  const named=new Set(additionalSupplies.map(r=>r.sample!.rowId))
  assert.ok(named.size>=539)
  for (const l of added) {
    assert.equal(named.has(l.rowId),l.origin==='supply' || l.origin==='case')
    if(l.origin==='label') assert.match(l.note,/未据此确认双方有直接购销关系/)
    if(l.origin==='supply') assert.match(l.note,/抽检表在同一行列明/)
    if(l.origin==='retail') assert.match(l.note,/未另列标称上游/)
    if(l.origin==='self') assert.match(l.note,/自产、自制或厂内抽检/)
  }
  const byId=new Map(added.map(l=>[l.rowId,l]))
  for (const s of additionalSupplies) {
    const l=byId.get(s.sample!.rowId)!
    assert.ok(l)
    assert.equal(!!s.when,/(购进|收货)$/.test(l.period))
    if(s.when) assert.equal(s.when,l.period.slice(0,10).replaceAll('.','-'))
    else assert.equal(statusAt(s),'uncertain')
    assert.notEqual(statusAt(s),'current')
  }
  const mixed = all.filter(r=>r.supplier.fullName==='重庆全成食品有限公司')
  assert.deepEqual(mixed.map(r=>r.labelled).sort(),[false,true])
  const field = rowsFor({q:'望都 香蕉',range:'disposal'}).rows
  assert.equal(field.length,1)
  assert.equal(field[0].link?.outcome,'免予处罚')
  assert.equal(field[0].orders[0].when,'2024-10-15')
  assert.equal(field[0].date,'2025-01-09')
  for (const num of ['SBJ25650000806031240','GZJ25650000806031259']) {
    const rows=rowsFor({q:num}).rows
    assert.equal(rows.length,1)
    assert.equal(rows[0].orders[0].when,'2025-06-23')
    assert.equal(rows[0].link?.sources.length,3)
    assert.match(rows[0].link!.note,/生产日期/)
    assert.match(rows[0].link!.locator!,/补充抽检表/)
  }
  const other=rowsFor({q:'武汉云海雅斯',range:'linked'}).rows[0]
  assert.equal(other.orders[0].when,'')
  assert.match(other.link!.period,/抽样$/)
  const ads=searchCatalog('火爆牛肉干','','latest').partners
  assert.equal(ads.length,1)
  assert.equal(ads[0].incoming[0].supplier.fullName,'重庆全成食品有限公司')
})

test('every sample, case event and trade occurrence appears exactly once on the map',()=>{
  const allLinks = suppliers.flatMap(s=>s.links)
  const standaloneCases = suppliers.filter(s=>!s.links.length && s.events.some(isCaseEvent)).length
  assert.equal(all.length, allLinks.length + standaloneCases + 63)
  assert.equal(new Set(all.map(r=>r.id)).size,all.length)
  assert.deepEqual(new Set(all.filter(r=>r.link).map(r=>r.link)),new Set(allLinks))
  assert.equal(all.flatMap(r=>r.orders).length,supplies.length)
  assert.deepEqual(new Set(all.flatMap(r=>r.orders)),new Set(supplies))
  assert.equal(rowsFor({}).rows.length, allLinks.length + standaloneCases)
  assert.equal(rowsFor({range:'failed'}).rows.length, samples.length)
  assert.ok(rowsFor({range:'cases'}).rows.length >= 50)
  assert.ok(rowsFor({range:'linked'}).rows.length >= 583)
  assert.equal(rowsFor({range:'other'}).rows.length,63)
  assert.ok(rowsFor({range:'labels'}).rows.length >= 1660)
  assert.ok(all.every(r=>r.points.some(p=>p.path.length)))
  for(const r of all) {
    assert.equal(matchScope(r,'other'),!r.link && r.orders.length > 0)
    assert.equal(r.points.filter(p=>p.role==='store').length,Number(!!r.link))
    assert.equal(r.points.filter(p=>p.role==='buyer').length,r.orders.length)
    if(r.labelled) assert.equal(r.orders.length,0)
    if(!r.supplier.retailOnly) assert.equal(r.points[0].name,r.supplier.name)
    if(r.link) assert.equal(r.points.at(-1)!.name,r.link.target.name)
    for(const order of r.orders) assert.equal(!!order.sample,!!r.link)
    const link = mapDirectory(r)
    if(!r.orders.length) { assert.equal(link,undefined);continue }
    const f=parseDirectory(directoryHash(link))!
    const current=directoryRows(f).filtered.find(x=>x.key===f.focus)
    assert.ok(current && r.orders.includes(current.latest),r.id)
  }
})

test('region totals deduplicate roles, distinguish nearby names and never promote a province to a city',()=>{
  const province=rowsFor({area:'广东'})
  const local=rowsFor({area:'广东/深圳/龙岗区'})
  assert.ok(local.rows.length>=counts.longgangSamples)
  assert.equal(local.counts.store,local.rows.length)
  assert.equal(local.counts.buyer,0)
  assert.equal(province.byArea.get('深圳')!.items.length,rowsFor({area:'广东/深圳'}).rows.length)
  const f={...mapDefaults,area:'河北/保定/望都县',q:'香蕉'}
  assert.deepEqual(rowsFor(f).counts,{any:1,up:1,buyer:1,store:1})
  const BJ=regionOptions(samples,'store','北京')
  assert.equal(BJ[0].options.filter(([s])=>s==='北京').length,1)
  assert.ok(BJ[1].options.some(([s])=>s==='密云区'))
  assert.ok(!BJ[1].options.some(([s])=>s==='北京'))
  const set=rowsFor({pick:['广东','江西','上海']})
  assert.equal(set.rows.length,new Set(set.rows).size)
  assert.ok(set.rows.some(r=>r.id.startsWith('qiaogeng.hema-gz')))
  const dated=orderRows(set.rows,{...mapDefaults,sort:'earliest'}).map(r=>r.date)
  assert.deepEqual(dated,dated.toSorted())
  const path='上海/黄浦区'
  const matching=rowsFor({area:path,layer:'store'}).rows
  assert.ok(matching.every(r=>keyOf(r.points.at(-1)!.path)===path))
  for(const p of rowsFor({area:'福建',layer:'store'}).rows)
    assert.equal(p.points.at(-1)!.path[0],'福建')
  const q={q:'武汉云海雅斯',layer:'up' as const}
  assert.equal(rowsFor({...q,area:'安徽'}).rows.length,1)
  assert.equal(rowsFor({...q,area:'安徽/合肥'}).rows.length,0)
})

test('map links round trip and invalid scopes or repeated fields are rejected',()=>{
  assert.equal(mapHash(),'#/map')
  const f={...mapDefaults,pick:['江西','上海'],row:all[0].id,q:'商品?名称',sort:'latest' as const}
  assert.deepEqual(parseMap(mapHash(f)),f)
  for(const part of ['area=广东/北京','layer=x','range=passed','range=all&range=other','sort=2024','pick=浙江&pick=浙江','pick=x','q=a&q=b','private=1','category=1','row=wrong'])
    assert.equal(parseMap('#/map?'+part),undefined,part)
  assert.equal(rowsFor({q:'老碗会'}).rows.length,0)
  assert.equal(rowsFor({q:'老碗会',range:'other'}).rows.length,1)
  assert.equal(rowsFor({q:'DBJ26440300003772161',range:'all'}).rows.length,0)
})

test('disclosure windows and dated transactions are independent, including conflicting dates',()=>{
  const window=rowsFor({year:'3y'}).rows
  assert.ok(window.length>=2236)
  assert.ok(window.every(r=>r.date>=threeYearsFrom && r.date<=catalogDate))
  assert.equal(rowsFor({range:'recent'}).rows.length,19)
  assert.equal(rowsFor({range:'recent',year:'2025'}).rows.length,0)
  const two=rowsFor({q:'武汉市江夏区大售生鲜店',range:'recent'}).rows
  assert.equal(two.length,2)
  assert.deepEqual(new Map(two.map(r=>[r.product,r.link?.issue])),new Map([['大葱','噻虫嗪'],['胡萝卜','噻虫胺']]))
  assert.ok(two.every(r=>r.orders[0].when==='2026-08-13' && r.date==='2026-12-09'))
  const [mango]=rowsFor({q:'展飞果业商行 精品小台芒'}).rows
  assert.equal(mango.orders[0].when,'')
  assert.equal(matchScope(mango,'recent'),false)
  assert.ok(mango.link?.period.endsWith('抽样'))
  const [frog]=rowsFor({q:'湖南有机蛙 万盛店'}).rows
  assert.equal(frog.link?.sources.length,2)
  assert.equal(frog.orders[0].when,'2024-11-20')
  assert.match(frog.orders[0].refs[1].locator,/风险控制/)
  assert.doesNotMatch(frog.orders[0].refs[1].locator,/生产日期/)
  assert.equal(rowsFor({q:'月吟礼盒 万达瑞华'}).rows.length,0)
  assert.equal(rowsFor({q:'南京锦鹏瑞'}).rows[0].link?.target.kind,'餐饮企业')
  assert.equal(rowsFor({q:'颍上牧原肉食品 南京香山湖'}).rows.length,0)
  for (const bad of ['2027','year','3y&year=2026','__proto__']) assert.equal(parseMap('#/map?year='+bad),undefined)
  assert.equal(parseMap(mapHash({range:'recent',year:'2026'}))?.year,'2026')
})

test('every pictured location resolves through its own hierarchy, with explicit exceptions for development zones',async()=>{
  type Bundle=Record<string,import('../src/atlasGeometry.ts').Panel>
  const files=new Map<string,Bundle>()
  const load=async(code:string)=>{
    if(!files.has(code)) files.set(code,await Bun.file(new URL('../public/atlas/'+code+'.json',import.meta.url)).json())
    return files.get(code)!
  }
  const missing=new Set<string>()
  for(const r of all) for(const {path} of r.points) {
    let panel=(await load('cn'))['100000']
    let detail:Bundle={}
    for(const [i,name] of path.entries()){
      const shape=panel?.regions.find(t=>t[5]===name)
      if(!shape) {missing.add(path.join('/'));break}
      const [code,,x,y,d]=shape
      assert.ok(d.startsWith('M') && !/NaN|Infinity/.test(d),path.join('/'))
      assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=panel.w&&y<=panel.h)
      if(!i) detail=await load(code.slice(0,2))
      panel=detail[code]
    }
  }
  assert.deepEqual(missing,new Set(['重庆/两江新区','重庆/万盛经开区','吉林/长春/高新开发区','吉林/松原/经济技术开发区','吉林/长春/经济技术开发区','河南/郑州/经济技术开发区']))
})

test('the December review keeps every accepted row at its original source, role and lot', async()=>{
  const {default:log}=await import('../tools/refresh/reviews/2026-12-18.json',{with:{type:'json'}})
  assert.equal(log.decisions.length,184)
  assert.equal(new Set(log.decisions.map(r=>r[0])).size,184)
  assert.equal(log.files.length,15)
  assert.equal(new Set(log.files.map(f=>f[0])).size,12)
  const kept=log.decisions.filter(row=>row[6])
  assert.equal(kept.length,18)
  assert.equal(new Set(kept.map(row=>row[6])).size,18)
  for(const [,,,row,seq,why,id] of log.decisions){
    assert.ok(row && seq && Object.hasOwn(log.reasons,why))
    assert.equal(Boolean(id),['label','import','purchase'].includes(String(why)))
  }
  const {noticeRole}=await import('../src/data/schema.ts')
  for(const [,file,,row,seq,why,id] of kept){
    const result=all.find(x=>x.id===id)!
    const item=result.link!
    assert.deepEqual(item.sources.slice(0,2).map(c=>c.url),[log.files[Number(file)][0],log.files[Number(file)][2]])
    assert.ok(item.locator!.endsWith('第 '+row+' 行 · 序号 '+seq))
    assert.equal(result.orders.length,why==='purchase'?1:0)
    assert.equal(noticeRole(result.supplier,item),why==='purchase'?'':why==='import'?'标称进口商':'标称生产商')
    assert.doesNotMatch(result.supplier.fullName,/生产商：|委托商：|进口商：/)
    assert.doesNotMatch(item.target.fullName!,/平台|网店名称|拼多多|天猫|抖音/)
  }
  const pepper=all.find(x=>x.id==='r-a5d166e19889')!
  assert.equal(pepper.orders[0].when,'2026-05-22')
  assert.equal(statusAt(pepper.orders[0]),'history')
  assert.equal(pepper.link!.target.place!.district,'巴林右旗')
  assert.equal(pepper.supplier.place.basis,'name')
  assert.equal(pepper.supplier.place.district,'松山区')
  assert.match(pepper.link!.note,/进货来源/)
  assert.match(all.find(x=>x.id==='r-48a434aab349')!.link!.note,/复检仍不合格/)
  assert.match(all.find(x=>x.id==='r-c43cec6b7064')!.link!.note,/标称委托方为西安黄家食品/)
})

test('map endpoints and CSV never duplicate single-point records across upstream and downstream columns', async()=>{
  const {mapEndpoints,mapCsv}=await import('../src/mapExport.ts')
  const {preferredFilterSide,initialFilters}=await import('../src/Filters.tsx')
  const retailOnly=all.find(r=>r.supplier.retailOnly && r.points.length===1)!
  assert.ok(retailOnly)
  const retailEp=mapEndpoints(retailOnly)
  assert.equal(retailEp.up,undefined)
  assert.equal(retailEp.down?.name,retailOnly.link!.target.name)
  const retailCsv=mapCsv([retailOnly]).split('\r\n')[1]
  assert.ok(retailCsv.includes('未另列上游'))

  const standaloneCase=all.find(r=>r.supplier.id==='huakang' && !r.link)!
  assert.ok(standaloneCase)
  const caseEp=mapEndpoints(standaloneCase)
  assert.equal(caseEp.up?.name,'哈尔滨华康肉制品')
  assert.equal(caseEp.down,undefined)
  const caseCsv=mapCsv([standaloneCase]).split('\r\n')[1]
  assert.ok(caseCsv.includes('暂未披露具体下游'))

  assert.equal(preferredFilterSide({...initialFilters,review:'auto'},'supplier'),'partner')
  assert.equal(preferredFilterSide({...initialFilters,record:'cases'},'partner'),'supplier')
  assert.equal(preferredFilterSide(initialFilters,'supplier'),'supplier')
})
