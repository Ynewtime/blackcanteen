import { expect, test, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { atlasItems, mapDefaults, mapHash, matchRows, projectRows, threeYearsFrom } from '../src/atlas.ts'
import { recentFrom } from '../src/downstream.ts'

const allRows = atlasItems()
const defaultMapCount = matchRows(allRows, mapDefaults).length
const year3yCount = matchRows(allRows, { ...mapDefaults, year: '3y' }).length
const longgangCount = projectRows(matchRows(allRows, mapDefaults), { ...mapDefaults, area: '广东/深圳/龙岗区' }).rows.length

const btn=(p:Page,name:string)=>p.getByRole('button',{name,exact:true})
const field=(p:Page,name:string)=>p.getByRole('combobox',{name,exact:true})
const box=(p:Page)=>p.locator('.map-record')
const scope=(p:Page)=>field(p,'地图记录范围')
const demo = atlasItems().find(r=>r.link?.target.id==='hema-gz')!
const longgang='广东/深圳/龙岗区'
const chosen=(p:Page)=>p.locator('.map-stepper span')
const svg=(p:Page)=>p.locator('svg.atlas-drawing')
const marker=(p:Page,label:string)=>p.locator('.geo-label[data-area="'+label+'"]')
const search=(p:Page)=>p.getByRole('searchbox')
const level=(p:Page,name:string)=>field(p,'地图'+name)
const mapReady=(p:Page)=>expect(svg(p)).toBeVisible()

test('new navigation, role icons, selectable results and exact map location from the sample drawer',async({page})=>{
  await page.goto('/')
  await btn(page,'溯源地图').click()
  await mapReady(page)
  await expect(page).toHaveURL(/#\/map$/)
  await expect(scope(page)).toHaveValue('samples')
  await expect(page.locator('.map-table h2')).toContainText(String(defaultMapCount))
  await expect(chosen(page)).toHaveText('1 / '+defaultMapCount)
  await page.goto('/'+mapHash({row:demo.id}))
  await expect(box(page)).toContainText('炒酸菜')
  for(const [name,role] of [['江西','up'],['上海','buyer'],['广东','store']]) {
    await expect(marker(page,name).locator('[data-role="'+role+'"]')).toBeVisible()
  }
  await expect(page.locator('.atlas-arcs path.halo')).toHaveCount(2)
  await expect(box(page).locator('.map-chain li')).toHaveCount(3)
  await expect(box(page).locator('a[href^="https://"][rel*=noopener]').first()).toBeVisible()
  await btn(page,'抽检档案').click()
  const drawer=page.getByRole('dialog')
  await expect(drawer).toContainText('炒酸菜')
  await drawer.getByRole('button',{name:'在地图查看这份样品'}).first().click()
  await expect(drawer).toHaveCount(0)
  await expect(box(page)).toContainText('炒酸菜')
  await btn(page,'下一条记录').click()
  await expect(page).not.toHaveURL(new RegExp('row='+demo.id+'$'))
  await btn(page,'上一条记录').click()
  await expect(box(page)).toContainText('炒酸菜')
  await btn(page,'下一页').click()
  await page.locator('button.map-columns').first().click()
  const link=page.url()
  const selected=await page.locator('button.map-columns[aria-pressed=true] .table-product b').innerText()
  await page.reload()
  await expect(page).toHaveURL(link)
  await expect(box(page)).toContainText(selected)
  await expect(page.locator('button.map-columns[aria-pressed=true]')).toHaveCount(1)
})

test('point selection, breadcrumb, municipality, district, back and clear preserve the same geography',async({page})=>{
  await page.goto('/'+mapHash({row:demo.id}))
  await mapReady(page)
  await marker(page,'广东').click()
  await expect(level(page,'省级地区')).toHaveValue('广东')
  await expect(box(page)).toContainText('炒酸菜')
  await level(page,'城市').selectOption('深圳')
  await level(page,'区县').selectOption('龙岗区')
  await expect(page.locator('.atlas-scale-note')).toContainText('龙岗区')
  await expect(chosen(page)).toHaveText('1 / '+longgangCount)
  await expect(page.locator('.map-chain li.store')).toContainText('龙岗区')
  await expect(page.locator('.map-polygons path.selected')).toHaveCount(1)
  await page.goBack()
  await expect(level(page,'区县')).toHaveValue('')
  await expect(level(page,'城市')).toHaveValue('深圳')
  await level(page,'省级地区').selectOption('北京')
  await expect(level(page,'城市')).toHaveCount(0)
  await level(page,'区县').selectOption('密云区')
  await expect(page.locator('.map-intro')).toContainText('密云区')
  await btn(page,'上一级').click()
  await expect(level(page,'区县')).toHaveValue('')
  await expect(level(page,'省级地区')).toHaveValue('北京')
  await btn(page,'全国').click()
  await expect(page.locator('.map-intro')).toContainText('31 个省级地区')
})

test('box selection focuses a polygon, zoom and pan work, shared links restore selection',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async(s:string)=>{ document.documentElement.dataset.copied=s },
  }}))
  await page.goto('/#/map')
  await mapReady(page)
  const geo=page.locator('.map-polygons')
  await btn(page,'框选').click()
  await page.keyboard.press('Escape')
  await expect(btn(page,'框选')).toHaveAttribute('aria-pressed','false')
  await btn(page,'框选').click()
  const dot=page.locator('.area-dots [data-area="新疆"]')
  await expect(dot).toBeVisible()
  const rect=await dot.boundingBox()
  const start=await geo.getAttribute('transform')
  const x=rect!.x+rect!.width/2,y=rect!.y+rect!.height/2
  await page.mouse.move(x-10,y-10)
  await page.mouse.down()
  await page.mouse.move(x+12,y+12,{steps:5})
  await page.mouse.up()
  await expect(page.locator('.picked-areas')).toContainText('新疆')
  await expect(geo).not.toHaveAttribute('transform',start!)
  await btn(page,'复制地图链接').click()
  const url=await page.locator('html').getAttribute('data-copied')
  expect(url).toContain('pick=')
  await page.goto(url!)
  await expect(page.locator('.picked-areas')).toContainText('新疆')
  const fit=await geo.getAttribute('transform')
  await btn(page,'放大地图').click()
  await expect(geo).not.toHaveAttribute('transform',fit!)
  const enlarged=await geo.getAttribute('transform')
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+28,y+12,{steps:5})
  await page.mouse.up()
  await expect(geo).not.toHaveAttribute('transform',enlarged!)
  await btn(page,'恢复地图视野').click()
  await expect(geo).toHaveAttribute('transform',fit!)
  await btn(page,'清除框选').click()
  await expect(page.locator('.picked-areas')).toHaveCount(0)
  await expect(geo).toHaveAttribute('transform',start!)
})

test('hover reveals product and route, search separates labels, outcomes and other business',async({page},info)=>{
  await page.goto('/#/map')
  await mapReady(page)
  if (info.project.name==='desktop') {
    await marker(page,'新疆').hover()
    await expect(page.locator('.map-preview')).toContainText('新疆')
    await expect(page.locator('.map-preview b')).not.toBeEmpty()
    await page.mouse.move(0,0)
    await expect(page.locator('.map-preview')).toHaveCount(0)
  }
  await scope(page).selectOption('disposal')
  await search(page).fill('望都 香蕉')
  await expect(box(page)).toContainText('免予处罚')
  await expect(box(page)).toContainText('2024.10.15')
  await expect(box(page)).toContainText('2025.01.09')
  await expect(chosen(page)).toHaveText('1 / 1')
  await expect(box(page).locator('a').first()).toHaveAttribute('href',/wangdu\.gov\.cn/)
  await page.locator('.atlas-layers .store').click()
  await expect(box(page)).toContainText('水果店')
  await btn(page,'重置').click()
  await search(page).fill('老碗会')
  await expect(page.locator('.map-record')).toContainText('没有符合条件的记录')
  await scope(page).selectOption('other')
  await expect(page.locator('.map-warning')).toContainText('未证实')
  await expect(box(page)).toContainText('秦海餐饮')
  await expect(btn(page,'抽检档案')).toHaveCount(0)
  await expect(page.locator('.atlas-layers .store')).toBeDisabled()
  await btn(page,'重置').click()
  await scope(page).selectOption('labels')
  await expect(box(page)).toContainText('未证实直接购销')
  await expect(btn(page,'下游关系')).toHaveCount(0)
  await field(page,'地图食品品类').selectOption('水产海鲜')
  await expect(field(page,'地图食品品类')).toHaveValue('水产海鲜')
  await field(page,'地图排序').selectOption('earliest')
  await expect(field(page,'地图排序')).toHaveValue('earliest')
  await expect(page.locator('.map-table')).not.toContainText('列明供货方')
})

test('a shared announcement opens the selected product, not the other lot, including on back',async({page})=>{
  const entry=atlasItems().find(r=>r.product==='胡萝卜'&&r.link?.target.name.includes('赵大姐'))!
  const url='/'+mapHash({row:entry.id,area:'湖北/武汉/江夏区'})
  await page.goto(url)
  await expect(box(page)).toContainText('胡萝卜')
  await btn(page,'下游关系').click()
  await expect(page.locator('.inspection-note').first()).toContainText('胡萝卜')
  await expect(page.locator('.map-group').first()).toContainText('胡萝卜')
  await page.goBack()
  await expect(box(page)).toContainText('胡萝卜')
  await expect(level(page,'区县')).toHaveValue('江夏区')
  await btn(page,'全国定位').click()
  await expect(level(page,'省级地区')).toHaveValue('')
  await expect(box(page)).toContainText('胡萝卜')
})

test('regional export covers hidden pages, includes sources and excludes unrelated orders', async({page})=>{
  await page.goto('/'+mapHash({area:longgang, layer:'store'}))
  await expect(page.locator('.map-table li')).toHaveCount(10)
  const pending=page.waitForEvent('download')
  await btn(page,'导出 CSV').click()
  const file=await pending
  expect(file.suggestedFilename()).toContain(longgangCount+'条')
  const data=await readFile(await file.path(),'utf8')
  expect(data.trim().split('\r\n')).toHaveLength(longgangCount+1)
  expect(data).not.toMatch(/老碗会|个人标记|深圳大福来|未证实涉及问题批次/)
  expect(data).toContain('抽样编号')
  expect(data).toContain('https://amr.sz.gov.cn/')
  expect(data).toContain('禾承达')
})

test('geographies without a verified polygon remain selectable and do not invent an outline',async({page})=>{
  await page.goto('/'+mapHash({area:'河南/郑州'}))
  await mapReady(page)
  await page.locator('.map-extensions button').filter({hasText:'经济技术开发区'}).click()
  await expect(level(page,'区县')).toHaveValue('经济技术开发区')
  await expect(page.locator('.atlas-scale-note')).toContainText('保留上级示意')
  await expect(box(page)).toContainText('经')
})

test('map failure does not hide public records and a retry recovers',async({page})=>{
  await page.route('**/atlas/cn.json',r=>r.abort(),{times:1})
  await page.goto('/#/map')
  await expect(page.locator('.atlas-loading')).toContainText('地图暂未载入')
  await expect(box(page)).toContainText('样品关联')
  await btn(page,'重新加载').click()
  await mapReady(page)
  await page.goto('/#/map?range=passed')
  await expect(page.getByText('此地图链接已失效')).toBeVisible()
  await btn(page,'返回全国地图').click()
  await mapReady(page)
})

test('standalone map from disk has all map levels without a network request',async({page,context})=>{
  const sent:string[]=[]
  page.on('request',req=>{ if(/^https?:/.test(req.url())) sent.push(req.url()) })
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/blackcanteen.html')).href+mapHash({area:longgang}))
  await mapReady(page)
  await expect(marker(page,'龙岗区')).toBeVisible()
  await expect(btn(page,'复制地图链接')).toHaveCount(0)
  await btn(page,'全国').click()
  await level(page,'省级地区').selectOption('福建')
  await level(page,'城市').selectOption('福州')
  await mapReady(page)
  await expect(page.locator('.map-polygons path.interactive').first()).toBeAttached()
  expect(sent).toEqual([])
})

test('accessibility, dense maps and long labels at phone, tablet and desktop breakpoints',async({page},info)=>{
  test.setTimeout(60000)
  await page.goto('/#/map')
  await mapReady(page)
  const audit=async()=>{
    const {violations}=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
    expect.soft(violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary])).toEqual([])
  }
  await audit()
  const widths=info.project.name==='desktop'?[681,720,744,761,820,900,906,960,1024,1100,1152,1280,1440]:[320,350,360,375,390,412,480,540,640,680]
  for(const area of ['',longgang,'福建','新疆/巴音郭楞/和静县']){
    await page.goto('/'+mapHash({area}))
    await mapReady(page)
    for(const width of widths) {
      await page.setViewportSize({width,height:850})
      const failures=await page.evaluate(async()=>{
        await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
        const problems:string[]=[]
        if(document.body.scrollWidth>innerWidth+1) problems.push('page')
        const elements=document.querySelectorAll<HTMLElement>('.map-inputs,.map-layout,.atlas-actions,.atlas-layers,.map-utilities,.map-regions,.map-table,.map-columns,.map-compact,.picked-areas,.map-product,.map-refs,.map-record footer,.map-stepper')
        for(const e of elements) {
          if(e.clientWidth>0 && e.scrollWidth>e.clientWidth+2) problems.push(String(e.className))
        }
        const reset=document.querySelector<HTMLElement>('.map-utilities button')
        if(reset && reset.offsetHeight>42) problems.push('wrapped controls')
        const rects=[...document.querySelectorAll('.geo-label rect')].map(x=>x.getBoundingClientRect())
        if(rects.some((a,i)=>rects.slice(0,i).some(b=>a.right>b.left && b.right>a.left && a.bottom>b.top && b.bottom>a.top))) problems.push('labels')
        return [...new Set(problems)]
      })
      expect.soft(failures,area+' @ '+width).toEqual([])
    }
  }
  await audit()
})

test('separate disclosure time from supply dates, retain both on refresh and preserve product on drill-through',async({page})=>{
  await page.goto('/#/map')
  await mapReady(page)
  const year=field(page,'地图披露年份')
  await year.selectOption('3y')
  await expect(chosen(page)).toHaveText('1 / '+year3yCount)
  await expect(page.locator('.map-time-note')).toContainText(threeYearsFrom.replaceAll('-', '.'))
  await scope(page).selectOption('recent')
  await expect(chosen(page)).toHaveText('1 / 19')
  await expect(page.locator('.map-time-note')).toContainText(recentFrom.replaceAll('-', '.'))
  await year.selectOption('2025')
  await expect(page.locator('.no-record')).toContainText('没有符合条件的记录')
  await year.selectOption('2026')
  await search(page).fill('大售生鲜店')
  await expect(chosen(page)).toHaveText('1 / 2')
  await btn(page,'下一条记录').click()
  await page.reload()
  await expect(year).toHaveValue('2026')
  await expect(scope(page)).toHaveValue('recent')
  await expect(chosen(page)).toHaveText('2 / 2')
  const item=await box(page).locator('.map-product h3').textContent()
  expect(['大葱','胡萝卜']).toContain(item)
  await expect(box(page)).toContainText('2026.08.13')
  await expect(box(page)).toContainText('2026.12.09')
  await expect(box(page)).toContainText('免予处罚')
  await btn(page,'下游关系').click()
  await expect(page).toHaveURL(/#\/downstream\?.*scope=linked|#\/downstream\?[^#]*view=graph/)
  await expect(page.locator('.flow-page')).toContainText(item!)
  await page.goBack()
  await expect(chosen(page)).toHaveText('2 / 2')
  await btn(page,'重置').click()
  await expect(year).toHaveValue('')
  await expect(chosen(page)).toHaveText('1 / '+defaultMapCount)
})

test('desktop map and record card align bottoms cleanly and link unlinked case trade records',async({page},info)=>{
  test.skip(info.project.name!=='desktop','desktop split layout only')
  await page.setViewportSize({width:1440,height:900})
  await page.goto('/#/map?q=哈尔滨福润')
  await mapReady(page)
  const diff=()=>page.evaluate(()=>{
    const p=document.querySelector('.map-panel')!.getBoundingClientRect()
    const r=document.querySelector('.map-record')!.getBoundingClientRect()
    return {
      bottomDiff:Math.abs(p.bottom-r.bottom),
      topDiff:Math.abs(p.top-r.top),
      panelHeight:p.height,
      recordHeight:r.height,
    }
  })
  const collapsed=await diff()
  expect(collapsed.topDiff).toBeLessThanOrEqual(2)
  expect(collapsed.bottomDiff).toBeLessThanOrEqual(2)
  const details=box(page).locator('details')
  await expect(details).not.toHaveAttribute('open','')
  await details.locator('summary').click()
  await expect(details).toHaveAttribute('open','')
  const expanded=await diff()
  expect(expanded.bottomDiff).toBeLessThanOrEqual(2)
  expect(Math.abs(expanded.panelHeight-collapsed.panelHeight)).toBeLessThanOrEqual(2)
  await expect(box(page).getByRole('button',{name:/往来记录 \(4\)/})).toBeVisible()
})

test('map reset stays disabled at default view, fullscreen expands cleanly, and self-produced records deduplicate',async({page})=>{
  await page.goto('/#/map?row=r-b9b43e5340bd')
  await mapReady(page)
  await expect(btn(page,'恢复地图视野')).toBeDisabled()
  await expect(box(page).locator('.map-chain li')).toHaveCount(1)
  await expect(box(page).locator('.map-chain')).toContainText('自产自制 · 本单位受检')

  await btn(page,'放大地图').click()
  await expect(btn(page,'恢复地图视野')).toBeEnabled()
  await btn(page,'恢复地图视野').click()
  await expect(btn(page,'恢复地图视野')).toBeDisabled()

  await btn(page,'全屏查看地图').click()
  await expect(page.locator('.map-panel.is-fullscreen')).toBeVisible()
  const fullBox=await page.locator('.map-panel.is-fullscreen').boundingBox()
  const vp=page.viewportSize()!
  expect(Math.abs(fullBox!.width-vp.width)).toBeLessThanOrEqual(2)
  expect(Math.abs(fullBox!.height-vp.height)).toBeLessThanOrEqual(2)
  await page.keyboard.press('Escape')
  await expect(page.locator('.map-panel.is-fullscreen')).toHaveCount(0)
})
