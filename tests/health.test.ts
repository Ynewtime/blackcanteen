import assert from 'node:assert/strict'
import { test } from 'bun:test'
import { isAutoLink, isCaseEvent, isSampleLink, noticeRole } from '../src/data/schema.ts'
import { suppliers } from '../src/data/index.ts'
import { supplies } from '../src/data/downstream/index.ts'
import results from '../src/data/assays.json' with {type:'json'}
import { findReports, noFilters, outlets, searchCatalog } from '../src/catalog.ts'
import { defaultDirectory, directoryCsv, directoryHash, directoryRows, parseDirectory, scopedRows } from '../src/downstream.ts'
import { atlasItems, mapDefaults, mapHash, matchRows, parseMap } from '../src/atlas.ts'
import { mapCsv } from '../src/mapExport.ts'
import { sampleFor } from '../src/sampleContext.ts'
import { parseView, viewHash } from '../src/viewLink.ts'
import { merchantCsv } from '../src/merchantCsv.ts'
import { assaysFor, basisDescription, comparison, sampleKey, type Assay } from '../src/health/assays.ts'
import { degrees, gradeKeys, grades, hasProfile, profileFor, projectName } from '../src/health/profiles.ts'
import { assessment, impactFields, impactHeaders, matchesGrade } from '../src/health/impact.ts'
import { readCare, readProject, readSample, sampleOf, sampleMap, healthHash } from '../src/health/registry.ts'
import { projectRows, sourceRows } from '../src/health/exports.ts'
import { samplingNote } from '../src/health/results.ts'
import { adviceFor } from '../src/health/advice.ts'
import { references } from '../src/health/references.ts'

const all=atlasItems()
const samples=suppliers.flatMap(s=>s.links.filter(isSampleLink))
const verifiedSamples=samples.filter(l=>!isAutoLink(l))
const analyses=samples.map(assessment)
const verifiedAnalyses=verifiedSamples.map(assessment)
const checks=analyses.flatMap(a=>a.items)
const verifiedChecks=verifiedAnalyses.flatMap(a=>a.items)
const lookup=(id:string)=>all.find(r=>r.id===id)!.link!

test('one and only one documented sample for every health view, including stores with repeated notices',()=>{
  const keys=new Set(samples.map(sampleKey))
  assert.equal(verifiedSamples.length,2243)
  assert.ok(keys.size>=2498)
  assert.equal(keys.size,samples.length)
  assert.ok(Object.keys(results).every(k=>keys.has(k)))
  assert.equal(verifiedAnalyses.filter(a=>a.items.some(i=>i.assay[1])).length,2031)
  assert.equal(verifiedChecks.filter(i=>i.assay[1]).length,2331)
  assert.equal(verifiedChecks.length,2574)
  assert.ok(checks.length>=2854)
  assert.equal(verifiedAnalyses.filter(a=>a.items.length>1).length,253)
  assert.equal(verifiedAnalyses.filter(a=>new Set(a.items.map(i=>i.grade)).size>1).length,55)
  assert.ok(new Set(checks.map(i=>projectName(i.assay[0]))).size>=181)
  for(const l of samples) {
    const sample=sampleOf(l)
    assert.equal(sample.link,l)
    assert.equal(l.test??l.evidence,'抽检不合格')
    assert.equal(readSample(healthHash(sample))?.link,l)
    assert.equal(parseMap(sampleMap(sample))?.row,sample.id)
    const {primary,items}=assessment(l)
    assert.ok(items.includes(primary))
    assert.equal(new Set(items.map(i=>i.assay[0])).size,items.length)
    for(const i of items) {
      assert.ok(gradeKeys.indexOf(primary.grade)<=gradeKeys.indexOf(i.grade))
      if (!isAutoLink(l)) assert.ok(hasProfile(i.assay[0]),i.assay[0])
      assert.ok(grades[i.grade] && degrees[i.degree] && i.effect.length && i.detail.length)
      assert.ok(i.headline.length>0 && [...i.headline].length<=11, i.name+' 卡片短句')
      assert.doesNotMatch(i.headline,/[\r\n…]/)
      assert.ok(i.refs.length || i.grade==='unclear',i.assay[0])
      assert.equal(new Set(i.refs).size,i.refs.length)
      const care=adviceFor(i)
      if(care) {
        assert.equal(i.grade,'serious')
        assert.ok(i.refs.includes(care.ref))
      }
      for (const k of i.refs) assert.ok(references[k]?.title && references[k].url)
      const hash=healthHash(sample,i.assay[0])
      assert.equal(readProject(hash,sample),i.assay[0])
      assert.equal(readSample(hash)?.link,l)
    }
  }
  for (const outlet of outlets.values()) for(const link of outlet.incoming) {
    if (!isSampleLink(link)) continue
    const l=sampleOf(link).link
    assert.equal(l.rowId,link.rowId)
    assert.equal(l.target.id,outlet.id)
    assert.equal(l.item,link.item)
    assert.equal(l.period,link.period)
    assert.deepEqual(assaysFor(l),assaysFor(link))
  }
})

test('health evidence has traceable references, distinct from the inspection of the lot',()=>{
  const refs=Object.values(references)
  assert.equal(refs.length,83)
  assert.equal(new Set(refs.map(r=>r.url)).size,refs.length)
  for(const r of refs) {
    const url=new URL(r.url)
    assert.equal(url.protocol,'https:')
    assert.ok(!url.username && !url.password)
    assert.doesNotMatch(url.href,/utm_|chatgpt|localhost|127\.0\.0\.1/i)
    assert.match(r.title,/[^｜]+｜.+/)
  }
  assert.equal(sourceRows(all).length,refs.length+1)
  assert.equal(profileFor(['一项未知的含铅测试']).grade,'unclear')
  assert.equal(profileFor(['铅（以Pb计）']).grade,'serious')
  assert.equal(profileFor(['菌落总数']).grade,'indicator')
  assert.equal(profileFor(['铬（以Cr计）']).grade,'unclear')
  assert.equal(profileFor(['标签','配料表中未标示食品添加剂（阿斯巴甜）']).grade,'serious')
  assert.equal(profileFor(['标签','配料表中未标示食品添加剂（甜蜜素）']).grade,'indicator')
})

test('separate label, range, nutrient and safety determinations even in one notice',()=>{
  const vinegar=assessment(lookup('r-87894fbf990a')).primary
  assert.deepEqual(vinegar.assay.slice(1,3),['0.403g/kg','≤1.0g/kg'])
  assert.equal(vinegar.grade,'indicator')
  assert.equal(vinegar.assay[4],'within')
  assert.doesNotMatch(vinegar.effect,/肝|肾|中毒/)
  assert.equal(assessment(lookup('r-7559392c31c9')).primary.grade,'indicator')
  const aluminium=assessment(lookup('r-7a65e1d8140f')).items.find(i=>i.name.startsWith('铝'))!
  assert.equal(aluminium.grade,'caution')
  assert.equal(aluminium.assay[4],'both')
  const multi=assessment(lookup('r-59adb70afe85'))
  assert.equal(multi.items.length,11)
  const b2=multi.items.find(i=>i.assay[0]==='维生素B2')!
  assert.match(basisDescription(b2.assay),/低于.*80%/)
  assert.equal(b2.assay[1],'0.915mg/每日')
  assert.match(b2.assay[3]!,/^≥1.12/)
  for (const i of checks) {
    if (i.assay[3]) assert.ok(i.assay[4])
    if (i.assay[4]) assert.ok(i.assay[3] && basisDescription(i.assay))
    if (i.assay[4]==='within' || i.assay[4]==='claim') assert.equal(i.grade,'indicator')
  }
})

test('ratios only compare unambiguous readings and never affect severity',()=>{
  const yes:Assay=['铅','50.5mg/kg','≤0.8mg/kg']
  assert.match(comparison(yes),/63.13 倍/)
  assert.deepEqual(assaysFor(lookup('r-5b0869d30652'))[0].slice(1,3),yes.slice(1,3))
  assert.equal(profileFor(yes),profileFor(['铅']))
  for(const [reading,standard] of [
    ['3mg/kg','≥2mg/kg'],['3mg/kg','≤2μg/kg'],['3mg/kg','≤0mg/kg'],['3mg/kg','≤5mg/kg'],
    ['3mg/kg','不得使用'],['3mg/kg','未检出'],['3.0%','≤2%'],['1.00001mg/kg','≤1mg/kg'],
    ['3mg/kg','1—2mg/kg'],['3mg/kg；5mg/kg','≤2mg/kg'],['1.5×10²mg/kg','≤2mg/kg'],
    ['0.086','≤0.02'],['12CFU/g','n=5,c=2,m=10CFU/g'],['未检出','≤2mg/kg'],
  ]) assert.equal(comparison(['测试',reading,standard]),'')
  assert.equal(verifiedChecks.filter(i=>comparison(i.assay)).length,881)
  assert.ok(checks.filter(i=>comparison(i.assay)).length>=978)
  for (const {assay:a} of checks) if(a[4] || !a[1]) assert.equal(comparison(a),'')
})

test('different products in a case are not cross-assigned lab readings or intended uses',()=>{
  for(const [id,name,reading] of [
    ['r-079218a6d4af','牛蛙','160μg/kg'],['r-b3bfac3e66b1','红薯','0.12mg/kg'],
    ['r-2721d90e9096','黄骨鱼','459μg/kg'],['r-a37e885b390f','精品小台芒（芒果）','0.15mg/kg'],
    ['r-5cae365f3b86','牛蛙','142μg/kg'],['r-34343b8743ee','山东老姜',undefined],
  ] as const) {
    const l=lookup(id)
    assert.equal(l.item,name)
    assert.equal(assaysFor(l)[0][1],reading)
  }
  assert.match(lookup('r-fc1402d517ad').note,/内部员工餐/)
  assert.match(lookup('r-113a469aae78').note,/摆盘/)
  assert.equal(assaysFor(lookup('r-eec8af82645c'))[0][1],undefined)
  assert.equal(assessment(lookup('r-8290acb541f0')).primary.name,'氧乐果')
})

test('directory, home, archive, map and saved links filter the exact same sample population',()=>{
  assert.deepEqual(gradeKeys.map(g=>verifiedSamples.filter(l=>matchesGrade(l,g)).length),[398,1239,575,31])
  for(const grade of gradeKeys) {
    const expected=new Set(samples.filter(l=>matchesGrade(l,grade)).map(sampleKey))
    const expectedUpstream=new Set(suppliers.filter(s=>!s.retailOnly).flatMap(s=>s.links.filter(l=>isSampleLink(l)&&matchesGrade(l,grade))).map(sampleKey))
    const {found,partners}=searchCatalog('','','latest',{...noFilters,grade})
    assert.deepEqual(new Set(found.flatMap(s=>s.links.map(sampleKey))),expectedUpstream)
    assert.deepEqual(new Set(partners.flatMap(p=>p.incoming.map(sampleKey))),expected)
    assert.deepEqual(new Set(findReports('','','','',grade).flatMap(r=>r.matched.map(sampleKey))),expected)
    const maps=matchRows(all,{...mapDefaults,range:'all',grade})
    assert.deepEqual(new Set(maps.map(m=>sampleKey(m.link!))),expected)
    const records=directoryRows({...defaultDirectory,scope:'all',grade}).filtered.flatMap(r=>r.records)
    assert.deepEqual(new Set(records),new Set(supplies.filter(s=>matchesGrade(sampleFor(s),grade))))
    assert.equal(parseMap(mapHash({grade}))!.grade,grade)
    assert.equal(parseDirectory(directoryHash({grade}))!.grade,grade)
    assert.equal(parseView(viewHash({...parseView('#/home'),filters:{...noFilters,grade,category:''}})).filters.grade,grade)
  }
  for(const invalid of ['grade=__proto__','grade=fake','grade=caution&grade=indicator']) {
    assert.ok(parseView('#/home?'+invalid).unavailable)
    assert.equal(parseMap('#/map?'+invalid),undefined)
    assert.equal(parseDirectory('#/downstream?'+invalid),undefined)
  }
  assert.equal(parseMap('#/map?range=other&grade=serious'),undefined)
  assert.equal(parseDirectory('#/downstream?scope=unlinked&grade=serious'),undefined)
})

test('ordinary dealings and non-sampling risk leads have no health fields or health deep links, including mixed pairs',()=>{
  const ordinary=all.filter(r=>!r.link && r.orders.length > 0)
  const nonSampling=all.filter(r=>!isSampleLink(r.link))
  assert.equal(ordinary.length,63)
  assert.ok(nonSampling.length > ordinary.length)
  for (const row of nonSampling) assert.equal(readSample('#/health/'+row.id),undefined)
  assert.ok(ordinary.every(r=>r.orders.every(o=>!sampleFor(o))))
  const paired=directoryCsv(scopedRows('unlinked'))
  assert.equal(paired.length,49)
  for(const row of paired.slice(1)) assert.deepEqual(row.slice(-impactHeaders.length),impactFields([]))
  for(const row of mapCsv(ordinary).trim().split('\r\n').slice(1))assert.ok(row.endsWith(',"","","",""'))
  const alone=projectRows(nonSampling)
  assert.equal(alone.length,1)
  const rows=projectRows(all)
  assert.equal(rows.length,checks.length+1)
  assert.equal(new Set(rows.map(r=>r.length)).size,1)
  const csv=merchantCsv(searchCatalog('维生素B2','','latest').partners)
  assert.match(csv,/0\.915mg\/每日/)
  assert.match(csv,/健康科普来源/)
  assert.match(csv,/影响程度/)
  assert.doesNotMatch(csv,/个人笔记|本地备注/)
})

test('older batches retain the regulator file, item number, scientific notation and importer roles',()=>{
  const find=(no:string)=>samples.find(x=>x.sampleId===no)!
  const pork=find('DBJ23110118100237741')
  const loin=find('DBJ23110118100237742')
  assert.deepEqual(assaysFor(pork),[['恩诺沙星','1.79×10³μg/kg','≤100μg/kg'],['磺胺类（总量）','107μg/kg','≤100μg/kg']])
  assert.equal(assaysFor(loin)[0][1],'1.88×10³μg/kg')
  assert.equal(comparison(assaysFor(pork)[0]),'')
  assert.match(comparison(assaysFor(pork)[1]),/1\.07 倍/)
  assert.equal(pork.period,loin.period)
  assert.notEqual(sampleOf(pork).id,sampleOf(loin).id)
  assert.match(pork.locator!,/官方附件 4 第 2 项/)
  assert.match(loin.locator!,/官方附件 4 第 3 项/)
  const milk=find('GBJ24000000201735571ZX')
  assert.match(milk.period,/2024.02.29 生产/)
  assert.equal(milk.eventDate,'2026-01-16')
  assert.equal(sampleOf(milk).supplier.labelledImporter,true)
  assert.ok(new URL(milk.sources[1].url).searchParams.get('fileName')?.includes('附件18 乳制品'))
  const veg=find('GC18000000005130415')
  assert.deepEqual(assaysFor(veg),[['毒死蜱','0.52mg/kg','≤0.1mg/kg']])
  assert.match(veg.target.fullName!,/武汉/)
  for (const link of [pork,loin,milk,veg,find('SC20350000361480198'),find('GC18000000294931154'),
    find('GC18000000294931069'),find('GC18000000440330572')]) {
    assert.ok(link.locator && link.sources.some(s=>/\.gov\.cn\/.+\.xlsx?(?:$|\?)/.test(s.url)))
  }
  assert.ok(all.filter(r=>r.labelled&&r.supplier.labelledImporter).length>=3)
  assert.ok(all.filter(r=>r.labelled&&noticeRole(r.supplier,r.link)==='标称生产商').length>=1657)
})

test('every result card and every care prompt describes a matching sample',()=>{
  for(const sort of ['earliest','latest'] as const) {
    for(const q of ['黄豆芽 绿豆芽','铅','哈尔滨福润','二氧化硫','维生素','龙岗区','']) {
      const {found,partners}=searchCatalog(q,'',sort)
      assert.ok(found.every(r=>r.links.length>0 ? r.links[0].eventDate===r.event.date : isCaseEvent(r.event)))
      assert.equal(found.reduce((n,r)=>n+r.links.length,0),partners.reduce((n,p)=>n+p.incoming.filter(e=>!e.supplier.retailOnly).length,0))
    }
  }
  const cross=searchCatalog('黄豆芽 绿豆芽','','latest')
  assert.equal(cross.found.some(r=>r.supplier.name==='洮南凤东豆芽加工部'),false)
  const guided=analyses.filter(a=>a.items.some(adviceFor))
  assert.ok(guided.length>=235)
  assert.ok(guided.filter(a=>a.items.filter(adviceFor).length>1).length>=1)
  assert.equal(readCare(healthHash(sampleOf(lookup('r-05a5dd2b88ca')),undefined,true)),true)
  assert.ok(!readCare('#/health/r-05a5dd2b88ca?care=1&care=1'))
  assert.ok(!readCare('#/health/r-05a5dd2b88ca?care=0'))
})

test('multi-result explanations follow published counts, thresholds, units and inequalities',()=>{
  const plans=checks.filter(i=>i.readingNote)
  assert.ok(plans.length>=375)
  assert.ok(plans.every(i=>i.refs.includes('microPlan') && !comparison(i.assay)))
  assert.ok(plans.filter(i=>i.readingNote.startsWith('通报按')).length>=13)
  const note=(id:string)=>assessment(lookup(id)).primary.readingNote
  assert.equal(note('r-b07a1d7ef6a7'),'5 份均超过 100 CFU/mL，最多允许 2 份超过该值。')
  assert.match(note('r-05a5dd2b88ca'),/3 份中有 1 份检出/)
  assert.match(note('r-14631f0872ff'),/5 份中有 3 份检出/)
  assert.match(note('r-b1fd1c89760b'),/1 份超过 100 CFU\/g/)
  assert.match(note('r-28b64b0fac6f'),/1 份检出该菌/)
  const noteFor=(values:string,plan='n=5,c=2,m=10,M=100CFU/g')=>samplingNote(['大肠菌群',values,plan])
  assert.match(noteFor('＜10,10,100,100,1.1×10²CFU/g'),/1 份高于单份上限 100 CFU\/g/)
  assert.match(noteFor('10,10,100,100,100CFU/g'),/3 份超过 10 CFU\/g/)
  for (const text of ['<100,100,100,100,100CFU/g','10,100,200CFU/g','10,10,100,100,300CFU/mL',
    '10,10,10,10,10CFU/g','10,10,100,100,＞100CFU/g']) {
    assert.match(noteFor(text),/^通报按/)
  }
  for(const id of ['r-7e08b646ab38','r-d9a54556a484','r-142a2fea3389']) assert.match(note(id),/^通报按/)
})

test('the reviewed workbooks retain superscripted limits and distinguish qualitative results',()=>{
  const group=(id:string)=>assessment(lookup(id)).primary
  assert.equal(group('r-fbecbbca3487').assay[2],'n=5,c=2,m=10CFU/g,M=10²CFU/g')
  assert.match(group('r-fbecbbca3487').readingNote,/4 份高于单份上限 100 CFU/)
  assert.equal(group('r-7d4186992c1b').assay[2],'n=5,c=2,m=10³CFU/g,M=10⁴CFU/g')
  assert.match(group('r-7d4186992c1b').readingNote,/3 份高于单份上限 10,000 CFU/)
  assert.equal(group('r-48a434aab349').assay[1],undefined)
  assert.equal(comparison(group('r-fd4fc223f563').assay),'')
  assert.match(comparison(group('r-c43cec6b7064').assay),/2\.5 倍，高出 150%/)
})

test('verified PDF cells keep independent upper bounds, lower bounds and manufacturer roles',()=>{
  const mix=assessment(lookup('r-999208d0ffcd'))
  assert.equal(mix.primary.name,'铅')
  assert.equal(mix.items.length,3)
  assert.deepEqual(mix.items.map(i=>i.assay[2]),['n=5,c=2,m=10⁴,M=10⁵CFU/g','n=5,c=2,m=50,M=10²CFU/g','≤0.18mg/kg'])
  assert.match(mix.items[1].readingNote,/5 份均高于单份上限 100 CFU/)
  assert.match(comparison(mix.primary.assay),/1.33 倍/)
  const tablet=assessment(lookup('r-0d4c905aa61a'))
  assert.equal(tablet.items[1].grade,'indicator')
  assert.ok(tablet.items[1].refs.includes('ash'))
  assert.equal(tablet.items[2].assay[1],'未检出')
  const coffee=lookup('r-94c1b5633291')
  assert.equal(coffee.item,'生酮咖啡™（固体饮料）')
  assert.equal(assessment(coffee).primary.assay[2],'≥10⁶CFU/g')
  assert.ok(!comparison(assessment(coffee).primary.assay))
  const nuts=sampleOf(lookup('r-c00448e5f3c1'))
  assert.equal(nuts.supplier.fullName,'安徽省巢湖市烔炀明智炒货厂')
  assert.match(nuts.link.note,/委托生产企业为无为市严桥李氏食品有限公司/)
  assert.match(nuts.link.note,/复检结果/)
  assert.ok(!nuts.link.purchase)
  const shop=lookup('r-cada95709925')
  assert.equal(shop.target.kind,'网店')
  assert.equal(shop.target.fullName,'重庆初橙电子商务有限公司')
  assert.equal(shop.target.place?.district,'两江新区')
  assert.match(shop.note,/淘宝航仔川渝特产批发超市/)
  assert.ok(!shop.purchase)
})

test('follow-up tables preserve separate readings, original roles and failed retests',()=>{
  const sugar=lookup('r-18238eb60bcb')
  assert.deepEqual(assaysFor(sugar),[['干燥失重','8.47g/100g','≤3.50g/100g'],['总糖分','88.6g/100g','≥92.5g/100g']])
  assert.deepEqual(assaysFor(sugar).map(a=>Boolean(comparison(a))),[true,false])
  const calcium=lookup('r-cca96e375253')
  assert.deepEqual(assaysFor(calcium),[['氯化钙(以CaCl₂计)','36.9ω/%','38.0～45.0ω/%']])
  assert.equal(assessment(calcium).primary.grade,'indicator')
  assert.equal(comparison(assaysFor(calcium)[0]),'')
  assert.match(calcium.note,/复检不合格/)
  const seasoning=lookup('r-f5efcd0ba283')
  assert.equal(assaysFor(seasoning)[0][1],'初检：0.0441g/kg；复检：0.0404g/kg')
  assert.equal(comparison(assaysFor(seasoning)[0]),'')
  const baking=lookup('r-831f79ce60c1')
  assert.equal(assessment(baking).primary.grade,'unclear')
  assert.match(comparison(assaysFor(baking)[0]),/1\.8 倍/)
  const beef=lookup('r-927f788301ef')
  assert.equal(sampleOf(beef).supplier.fullName,'成都市川香源食品有限公司')
  assert.equal(beef.origin,'label')
  assert.match(beef.note,/成都好食川食品有限公司为委托商/)
  assert.ok(!beef.purchase && !supplies.some(s=>s.sample?.rowId===beef.rowId))
  assert.match(beef.locator!,/第 7 页 · 序号 48/)
  const old=lookup('r-5ba1e9401c84')
  assert.equal(old.eventDate,'2026-12-18')
  assert.equal(old.period,'2022.03.20 生产')
})
