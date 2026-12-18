import { test, expect } from '@playwright/test'

const phone = [320,340,350,355,360,375,380,381,390,393,412,430,460,461,480,519,520,521,540,590,600,601,645,646,680,719,720]
const larger = [721,735,760,761,768,800,801,820,834,852,880,881,912,920,960,990,991,1024,1040,1050,1051,1080,1100,1112,1140,1160,1161,1190,1200,1230,1231,1280,1300,1301,1366,1440,1680,1920]

for (const scope of ['home','downstream']) {
  test(scope + ' visual modes have reachable controls, clear tap targets and no overflow across breakpoints',async({page},info)=>{
    test.setTimeout(90000)
    const small = info.project.name === 'phone'
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    const broken:Record<string,number[]> = {}
    const paths = scope==='home' ?
      ['mode=graph&focus=fengshi%2Fnalati','mode=columns&side=partner','mode=timeline&side=partner'] :
      ['view=graph&supplier=fengshi','scope=unlinked&view=graph&region=广东+·+深圳','scope=all&view=graph&pivot=down&q=上海盒马物联网','view=columns&pivot=down','view=timeline']
    for (const path of paths){
      await page.goto('/#/'+scope+'?'+path)
      await page.locator('.trace-stage,.chronology').waitFor()
      const widths=small?phone:larger
      for(const width of widths){
        await page.setViewportSize({width,height:width>900&&width<1200?720:844})
        const checks=await page.evaluate(async()=>{
          await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
          const bad:string[]=[]
          if (document.documentElement.scrollWidth>innerWidth+1||document.body.scrollWidth>innerWidth+1) bad.push('document')
          const selectors = ['.mast-inner','.mast-inner nav','.mast-actions','.toolbar','.tools','.tabs','.filters',
            '.lookup-inner','.lookup-controls','.workspace-nav','.workspace-options','.flow-page','.flow-actions','.query-chips','.flow-check',
            '.trace-switch','.trace-switch button','.trace-bar','.trace-browser','.trace-turn','.disclosure-trigger',
            '.map-root','.map-stage','.map-board','.map-group','.map-leaf','.map-leaf-meta','.map-key','.middle-purchase',
            '.inspection-note','.inspection-line','.connection-note','.trace-facts dt','.trace-steps','.trace-evidence','.trace-facts','.trace-summary','.trace-rail','.trace-rail-list','.trace-rail-list > button','.trace-name','.trace-name strong',
            '.chronology','.chron-overview','.chron-years','.chron-tools','.chron-entry','.chron-open','.chron-name','.chron-sub',
            '.modal-content','.modal-scroll','.supply-badge','.flow-filter-toggle','.trace-origin','.merchant-intro','.search-box',
            '.select-control','.trace-context b','.trace-rail h3','.trace-proof-pane','.rail-date','.trace-date']
          for(const item of document.querySelectorAll<HTMLElement>(selectors.join(','))){
            if (!item.offsetWidth) continue
            if(item.scrollWidth>item.clientWidth+2) bad.push(item.className+': overflow')
            const rect=item.getBoundingClientRect()
            if(rect.left < -1 || rect.right>innerWidth+1) bad.push(item.className+': outside viewport')
          }
          const line = (s:string) => document.querySelector(s)?.getBoundingClientRect()
          const nav=line('.mast-inner nav'),logo=line('.wordmark'),actions=line('.mast-actions')
          if(nav&&logo&&actions&&(nav.left<logo.right+3||actions.left<nav.right+3)) bad.push('header overlap')
          const map=line('.map-board')
          const mobile=line('.map-narrow')
          const pane=line('.trace-proof-pane')
          if(map && !!map.width !== (innerWidth>720)) bad.push('horizontal map')
          if(mobile && !!mobile.width !== (innerWidth<=720)) bad.push('vertical map')
          if(pane && !!pane.width !== (innerWidth>1050)) bad.push('evidence rail')
          if(map?.width){
            const count=(s:string)=>document.querySelectorAll(s).length
            const connections=[...document.querySelectorAll<SVGPathElement>('.map-wires > path')]
            if(connections.length!==count('.map-board .map-group')+count('.map-board .map-leaf')) bad.push('missing connectors')
            for (const path of connections){
              const p = path.getBoundingClientRect()
              if(p.width<12 || p.left<map.left-1||p.right>map.right+1||p.top<map.top-1||p.bottom>map.bottom+1) bad.push('misplaced connectors')
            }
          }
          for (const region of document.querySelectorAll<HTMLElement>('.workspace-nav,.lookup-inner,.trace-bar,.chron-tools,.toolbar')){
            const items=[...region.querySelectorAll<HTMLElement>('label,button,.trace-context,.search-box input,.trace-select > span')].filter(el=>el.offsetWidth)
            for (let i=0;i<items.length;i++) {
              const a=items[i].getBoundingClientRect()
              if(a.height<24||a.width<24) {
                if(items[i].matches('label,button')) bad.push('small touch '+items[i].className)
              }
              for(const j of items.slice(i+1)){
                if(items[i].contains(j)||j.contains(items[i]))continue
                const b=j.getBoundingClientRect()
                if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
                  bad.push(region.className+': controls overlap')
              }
            }
          }
          for (const card of document.querySelectorAll('.chron-open')){
            const name=card.querySelector('.chron-name')!
            const badge=card.querySelector('.supply-badge')!.getBoundingClientRect()
            const text=document.createRange()
            text.selectNodeContents(name)
            if([...text.getClientRects()].some(t=>Math.min(t.right,badge.right)-Math.max(t.left,badge.left)>1 && Math.min(t.bottom,badge.bottom)-Math.max(t.top,badge.top)>1)) bad.push('timeline badge overlap')
          }
          return [...new Set(bad)]
        })
        for(const issue of checks) (broken[path+' '+issue]??=[]).push(width)
      }
    }
    expect(errors).toEqual([])
    expect(broken).toEqual({})
  })
}

test('rotating and resizing keeps node selection, opens the right evidence UI and never obscures the closing action',async({page},info)=>{
  test.setTimeout(50000)
  const small=info.project.name==='phone'
  const widths=small?[320,375,414,667,720]:[721,768,820,990,1024,1050,1051,1160,1366]
  await page.goto('/#/downstream?scope=unlinked&view=graph&supplier=furun')
  for(const width of widths) {
    await page.setViewportSize({width,height:width>600?540:750})
    const node = page.locator('.map-leaf:visible').filter({hasText:'临沂宝利'})
    await node.click()
    await expect(node).toHaveAttribute('aria-pressed','true')
    if(width<=1050){
      const drawer=page.getByRole('dialog')
      await expect(drawer).toBeVisible()
      await expect(drawer).toContainText('2026.09.26')
      const close = drawer.getByRole('button',{name:'关闭',exact:true})
      await expect(close).toBeInViewport()
      expect(await drawer.evaluate(d=>[d,...d.querySelectorAll('.trace-evidence,.modal-scroll,.flow-proof,.trace-date')].every(e=>e.scrollWidth<=e.clientWidth+1))).toBe(true)
      await close.click()
    }else{
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.locator('.trace-proof-pane')).toContainText('2026.09.26')
    }
  }
})


test('view, status and export menus stay reachable in portrait, landscape and split screen', async ({page}, info) => {
  test.setTimeout(45000)
  const sizes=info.project.name==='phone'
    ? [[320,568],[360,640],[390,844],[568,320],[667,375],[844,390]]
    : [[720,540],[768,1024],[820,480],[1024,680],[1051,610],[1366,768]]
  for (const [route, selectors] of [
    ['home',['.mode-picker']],
    ['downstream?view=graph',['.state-picker','.record-actions']],
  ] as const){
    await page.goto('/#/'+route)
    for (const [width,height] of sizes) {
      await page.setViewportSize({width,height})
      for (const selector of selectors) {
        if (selector==='.record-actions' && width>=1000) {
          for (const name of ['判定标准','复制链接','导出 CSV']) {
            await expect(page.getByRole('button',{name,exact:true})).toBeInViewport({ratio:.95})
          }
          continue
        }
        const trigger = page.locator(selector+' .disclosure-trigger')
        await trigger.click()
        const menu = page.locator(selector+' .disclosure-body')
        await expect(menu).toBeVisible()
        const last = menu.getByRole('button').last()
        await last.focus()
        await expect(last).toBeInViewport({ratio:0.95})
        const bounds=await menu.evaluate(el=>{
          const r=el.getBoundingClientRect()
          return { inside:r.x>=0 && r.y>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1,
            contained:el.scrollWidth<=el.clientWidth+1, page:document.body.scrollWidth<=innerWidth+1 }
        })
        expect(bounds,selector+' '+width+'×'+height).toEqual({inside:true,contained:true,page:true})
        await page.keyboard.press('Escape')
        await expect(menu).toBeHidden()
        await expect(trigger).toBeFocused()
      }
    }
  }
})
