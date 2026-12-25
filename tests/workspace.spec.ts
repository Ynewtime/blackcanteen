import { expect, test, type Page } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { atlasItems, mapDefaults, mapHash, matchRows, projectRows } from '../src/atlas.ts'

const allRows = atlasItems()
const defaultMapCount = matchRows(allRows, mapDefaults).length
const failedCount = matchRows(allRows, { ...mapDefaults, range: 'failed' }).length
const casesCount = matchRows(allRows, { ...mapDefaults, range: 'cases' }).length
const autoCount = matchRows(allRows, { ...mapDefaults, review: 'auto' }).length
const longgang = '广东/深圳/龙岗区'
const longgangCount = projectRows(matchRows(allRows, mapDefaults), {
  ...mapDefaults,
  area: longgang,
}).rows.length
const demo = allRows.find((r) => r.link?.target.id === 'hema-gz')!

const mapSvg = (p: Page) => p.locator('svg.atlas-drawing')
const marker = (p: Page, label: string) => p.locator(`.geo-label[data-area="${label}"]`)
const headerSearch = (p: Page) => p.locator('header input[type="search"]')
const tableRows = (p: Page) => p.locator('.data-table tbody tr')
const sheet = (p: Page) => p.locator('.geist-sheet')

async function waitForWorkspace(page: Page) {
  await expect(mapSvg(page)).toBeVisible()
  await expect(page.locator('.map-polygons path[data-area]').first()).toBeVisible()
  await expect(tableRows(page).first()).toBeVisible()
}

async function selectMenuOption(page: Page, label: string, optionText: string | RegExp) {
  const trigger = page.getByRole('combobox', { name: label, exact: true })
  await trigger.click()
  const popover = page.locator('.geist-select-content:popover-open')
  await expect(popover).toBeVisible()
  const option = popover.getByRole('option', { name: optionText }).first()
  await option.scrollIntoViewIfNeeded()
  await option.click()
  await expect(popover).toHaveCount(0)
}

test('initial 1-Map + 1-Table render has monochrome mark, zero cartoon WebPs, and no 5-tab nav', async ({
  page,
}) => {
  await page.goto('/')
  await waitForWorkspace(page)

  // Single Map + Single Table workspace
  await expect(page.locator('section[aria-label="全国风险溯源地图"]')).toBeVisible()
  await expect(page.locator('section[aria-label="风险记录列表"]')).toBeVisible()

  // Monochrome SVG mark present, zero cartoon .webp assets in DOM or CSS
  const assetCheck = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')]
    const webpImgs = imgs.filter((img) => /\.webp|image\/webp/i.test(img.src))
    const markImg = document.querySelector('.wordmark img') as HTMLImageElement | null
    const allStyles = [...document.styleSheets]
      .flatMap((s) => {
        try {
          return [...s.cssRules].map((r) => r.cssText)
        } catch {
          return []
        }
      })
      .join('\n')
    return {
      webpImgCount: webpImgs.length,
      webpStyleCount: (allStyles.match(/\.webp|image\/webp/gi) || []).length,
      markSrc: markImg?.src ?? '',
      legacyNavCount: document.querySelectorAll('header nav').length,
      legacyCardCount: document.querySelectorAll('.catalog-card, .hero-art').length,
    }
  })

  expect(assetCheck.webpImgCount).toBe(0)
  expect(assetCheck.webpStyleCount).toBe(0)
  expect(assetCheck.markSrc).toMatch(/\.svg|image\/svg\+xml/i)
  expect(assetCheck.legacyNavCount).toBe(0)
  expect(assetCheck.legacyCardCount).toBe(0)

  // Default counts & pagination
  await expect(page.locator('.map-card-head .map-summary')).toContainText(
    defaultMapCount.toLocaleString('zh-CN'),
  )
  await expect(page.locator('.table-footer')).toContainText('第 1 /')
  await expect(tableRows(page)).toHaveCount(20)

  // About / Data & Methodology Dialog opens cleanly
  await page.getByRole('button', { name: '数据说明' }).click()
  const modal = page.locator('.geist-modal')
  await expect(modal).toBeVisible()
  await expect(modal).toContainText('不合格样品')
  await expect(modal).toContainText('待人工复核')
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
})

test('instant search, / shortcut, ⌘K Command Palette, and smart region drill-down suggestion', async ({
  page,
}) => {
  await page.goto('/')
  await waitForWorkspace(page)

  // `/` focuses searchbox when outside inputs
  await page.locator('main').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('/')
  await expect(headerSearch(page)).toBeFocused()

  // Instant search filters rows cleanly
  await headerSearch(page).fill('哈尔滨福润')
  await expect(tableRows(page).first()).toContainText('哈尔滨福润食品')
  await expect(page.locator('.active-filters-pill')).toContainText('已筛选 1 项')
  await page.getByRole('button', { name: '清空搜索' }).click()
  await expect(headerSearch(page)).toHaveValue('')

  // Smart region drill-down bridge for 龙岗区
  await headerSearch(page).fill('龙岗区')
  const regionStrip = page.locator('.table-strip.is-info')
  await expect(regionStrip).toContainText('检测到地区检索词「龙岗区」')
  await regionStrip.getByRole('button', { name: /在地图下钻至「深圳 · 龙岗区」/ }).click()
  await expect(headerSearch(page)).toHaveValue('')
  await expect(page.getByRole('combobox', { name: '地图区县' })).toContainText('龙岗区')
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(String(longgangCount))

  // Command Palette via ⌘K / Ctrl+K
  await page.keyboard.press('ControlOrMeta+k')
  const cmdDialog = page.locator('.geist-cmd-dialog')
  await expect(cmdDialog).toBeVisible()
  const cmdInput = cmdDialog.locator('.geist-cmd-input')
  await expect(cmdInput).toBeFocused()
  await cmdInput.fill('重置')
  await cmdDialog.getByRole('option', { name: /重置全部筛选条件/ }).click()
  await expect(cmdDialog).toBeHidden()
  await expect(page.getByRole('combobox', { name: '地图省级地区' })).toContainText('全部省份')

  // Command Palette scope jump -> 涉案督办
  await page.keyboard.press('ControlOrMeta+k')
  await expect(cmdDialog).toBeVisible()
  await cmdDialog.locator('.geist-cmd-input').fill('督办')
  await cmdDialog.getByRole('option', { name: /仅看重大涉案与挂牌督办/ }).click()
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(String(casesCount))
})

test('bi-directional Map <-> Table sync, region breadcrumbs, municipality, dev zone, and Back', async ({
  page,
}, testInfo) => {
  await page.goto('/' + mapHash({ row: demo.id }))
  await waitForWorkspace(page)

  // Verify live route arc & role pins for demo row (江西 up -> 上海 buyer -> 广东 store)
  await expect(page.locator('.atlas-arcs path.halo')).toHaveCount(2)
  for (const [name, role] of [
    ['江西', 'up'],
    ['上海', 'buyer'],
    ['广东', 'store'],
  ]) {
    await expect(marker(page, name).locator(`[data-role="${role}"]`)).toBeVisible()
  }

  // Desktop hover sync: table row hover illuminates map arc; map hover shows zero-clipart card
  if (testInfo.project.name === 'desktop') {
    await headerSearch(page).fill('哈尔滨福润')
    await expect(tableRows(page).first()).toContainText('白条肉')
    await tableRows(page).first().hover()
    await expect(page.locator('.map-card-foot')).toContainText('预览流向：白条肉')
    await expect(page.locator('.atlas-arcs path.halo')).toHaveCount(1)
    await page.getByRole('button', { name: '清空搜索' }).click()
    await expect(tableRows(page)).toHaveCount(20)

    // Hover Xinjiang on map -> hover card with zero clipart & table highlight sync
    const xj = marker(page, '新疆')
    await expect(xj).toBeVisible()
    const box = await xj.boundingBox()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    const hoverCard = page.locator('.map-hover-card')
    await expect(hoverCard).toBeVisible()
    await expect(hoverCard).toContainText('新疆')
    await expect(hoverCard.locator('img')).toHaveCount(0)
    await page.mouse.move(0, 0)
    await expect(hoverCard).toHaveCount(0)
  }

  // Click region on map / breadcrumb drill-down + browser Back steps up
  await selectMenuOption(page, '地图省级地区', /^广东/)
  await expect(page.getByRole('combobox', { name: '地图省级地区' })).toContainText('广东')
  await selectMenuOption(page, '地图城市', /^深圳/)
  await selectMenuOption(page, '地图区县', /^龙岗区/)
  await expect(page.locator('.atlas-scale-note')).toContainText('龙岗区')
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(String(longgangCount))
  await expect(page.locator('.map-polygons path.selected')).toHaveCount(1)

  await page.goBack()
  await expect(page.getByRole('combobox', { name: '地图城市' })).toContainText('深圳')
  await expect(page.getByRole('combobox', { name: '地图区县' })).toContainText('全部区县')

  // Municipality skips city level (北京 -> 密云区)
  await selectMenuOption(page, '地图省级地区', /^北京/)
  await expect(page.getByRole('combobox', { name: '地图城市' })).toHaveCount(0)
  await selectMenuOption(page, '地图区县', /^密云区/)
  await expect(page.locator('.atlas-scale-note')).toContainText('密云区')

  await page.getByRole('button', { name: '上一级' }).click()
  await expect(page.getByRole('combobox', { name: '地图区县' })).toContainText('全部区县')
  await page.getByRole('button', { name: '全国', exact: true }).click()
  await expect(page.getByRole('combobox', { name: '地图省级地区' })).toContainText('全部省份')

  // Development zone without verified polygon remains selectable
  await page.goto('/' + mapHash({ area: '河南/郑州' }))
  await waitForWorkspace(page)
  await page.locator('.map-extensions button').filter({ hasText: '经济技术开发区' }).click()
  await expect(page.getByRole('combobox', { name: '地图区县' })).toContainText('经济技术开发区')
  await expect(page.locator('.atlas-scale-note')).toContainText('保留上级示意')
})

test('keyboard table roving focus (ArrowDown/ArrowUp/Enter) syncs active row and opens Detail Sheet', async ({
  page,
}) => {
  await page.goto('/')
  await waitForWorkspace(page)

  const row0 = tableRows(page).nth(0)
  const row1 = tableRows(page).nth(1)
  const product1 = await row1.locator('.cell-primary').innerText()

  await row0.focus()
  await expect(row0).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(row1).toBeFocused()
  await expect(row1).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/row=/)

  await page.keyboard.press('Enter')
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('.sheet-title')).toHaveText(product1)
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toBeHidden()

  await row1.focus()
  await page.keyboard.press('ArrowUp')
  await expect(row0).toBeFocused()
  await expect(row0).toHaveAttribute('aria-selected', 'true')
})

test('map controls (+/-/reset/fullscreen), Esc unwind order (box-select -> fullscreen), and box-select', async ({
  page,
}) => {
  await page.goto('/')
  await waitForWorkspace(page)

  const zoomIn = page.getByRole('button', { name: '放大地图' })
  const zoomOut = page.getByRole('button', { name: '缩小地图' })
  const resetView = page.getByRole('button', { name: '恢复地图视野' })
  const expand = page.getByRole('button', { name: '全屏查看地图' })
  const geo = page.locator('.map-polygons')

  // Default state: `-` and `↺` disabled
  await expect(zoomOut).toBeDisabled()
  await expect(resetView).toBeDisabled()
  const baseTransform = await geo.getAttribute('transform')

  // Zoom in enables `-` and `↺`
  await zoomIn.click()
  await expect(zoomOut).toBeEnabled()
  await expect(resetView).toBeEnabled()
  const zoomedTransform = await geo.getAttribute('transform')
  expect(zoomedTransform).not.toBe(baseTransform)

  // Pan updates transform and reset restores default view
  const stageBox = (await mapSvg(page).boundingBox())!
  const cx = stageBox.x + stageBox.width / 2
  const cy = stageBox.y + stageBox.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx + 36, cy + 18, { steps: 5 })
  await page.mouse.up()
  expect(await geo.getAttribute('transform')).not.toBe(zoomedTransform)

  await resetView.click()
  await expect(geo).toHaveAttribute('transform', baseTransform!)
  await expect(resetView).toBeDisabled()
  await expect(zoomOut).toBeDisabled()

  // Fullscreen expand + Esc unwind order: box-select cancels first, then fullscreen exits
  await expand.click()
  const fullCard = page.locator('.map-card.is-fullscreen')
  await expect(fullCard).toBeVisible()
  const fullBox = (await fullCard.boundingBox())!
  const vp = page.viewportSize()!
  expect(Math.abs(fullBox.width - vp.width)).toBeLessThanOrEqual(2)
  expect(Math.abs(fullBox.height - vp.height)).toBeLessThanOrEqual(2)

  const brushBtn = page.locator('.brush-switch')
  await brushBtn.click()
  await expect(brushBtn).toHaveAttribute('aria-pressed', 'true')

  // First Escape cancels box-select while staying fullscreen
  await page.keyboard.press('Escape')
  await expect(brushBtn).toHaveAttribute('aria-pressed', 'false')
  await expect(fullCard).toBeVisible()

  // Second Escape exits fullscreen
  await page.keyboard.press('Escape')
  await expect(fullCard).toHaveCount(0)

  // Box-select drag over Xinjiang dot filters table & shows chip strip
  await brushBtn.click()
  const xjDot = page.locator('.area-dots [data-area="新疆"]')
  await expect(xjDot).toBeVisible()
  const dotBox = (await xjDot.boundingBox())!
  const dx = dotBox.x + dotBox.width / 2
  const dy = dotBox.y + dotBox.height / 2
  await page.mouse.move(dx - 12, dy - 12)
  await page.mouse.down()
  await page.mouse.move(dx + 14, dy + 14, { steps: 5 })
  await page.mouse.up()

  const pickStrip = page.locator('.table-strip.is-info')
  await expect(pickStrip).toContainText('新疆')
  await page.getByRole('button', { name: '清除框选' }).click()
  await expect(pickStrip).toHaveCount(0)
})

test('Detail Sheet: embedded Health Impact, self-produced dedup, entity drill-through + back-stack, [ ] stepper, copyable sample ID', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copied = text
        },
      },
    })
  })

  // 1. Self-produced deduplication (row=r-b9b43e5340bd)
  await page.goto('/#/map?row=r-b9b43e5340bd')
  await waitForWorkspace(page)
  await page.locator('.data-table tbody tr.is-active').first().click()
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('.provenance-step')).toHaveCount(1)
  await expect(sheet(page).locator('.provenance-chain')).toContainText('自产自制 · 本单位受检')
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toBeHidden()

  // 2. Embedded Health Impact (检验结果 / 吃过怎么办) on 倦鸟酒
  await page.goto('/')
  await waitForWorkspace(page)
  await headerSearch(page).fill('倦鸟酒')
  await expect(tableRows(page)).toHaveCount(1)
  await tableRows(page).first().click()
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page)).toContainText('甲醇')
  await expect(sheet(page)).toContainText('重症可危及生命')

  await sheet(page).getByRole('radio', { name: '吃过怎么办' }).click()
  await expect(sheet(page).locator('a[href="tel:120"]')).toBeVisible()
  await expect(sheet(page)).toContainText('怀疑甲醇中毒时')
  await sheet(page).getByRole('radio', { name: '检验结果' }).click()
  await expect(sheet(page)).toContainText('实测结果')
  await page.keyboard.press('Escape')
  await expect(sheet(page)).toBeHidden()

  // 3. Copyable 抽样编号, [ ] stepper, and entity drill-through + back-stack
  await page.getByRole('button', { name: '清空搜索' }).click()
  await expect(tableRows(page)).toHaveCount(20)
  const firstProduct = await tableRows(page).nth(0).locator('.cell-primary').innerText()
  const secondProduct = await tableRows(page).nth(1).locator('.cell-primary').innerText()

  await tableRows(page).nth(0).click()
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('.sheet-title')).toHaveText(firstProduct)

  // Click-to-copy sample ID
  const copySampleBtn = sheet(page).locator('.evidence-grid button.copy-button').first()
  await expect(copySampleBtn).toBeVisible()
  const sampleIdText = (await copySampleBtn.innerText()).trim()
  expect(sampleIdText.length).toBeGreaterThan(5)
  await copySampleBtn.click()
  await expect(copySampleBtn).toContainText('已复制编号')
  expect(await page.locator('html').getAttribute('data-copied')).toBe(sampleIdText)

  // Keyboard `[` and `]` stepper
  await page.keyboard.press(']')
  await expect(sheet(page).locator('.sheet-title')).toHaveText(secondProduct)
  await expect(sheet(page).locator('.detail-stepper-count')).toContainText('2 /')
  await page.keyboard.press('[')
  await expect(sheet(page).locator('.sheet-title')).toHaveText(firstProduct)
  await expect(sheet(page).locator('.detail-stepper-count')).toContainText('1 /')

  // Entity drill-through + back-stack
  const entityBtn = sheet(page).locator('.provenance-name-btn').first()
  const entityName = (await entityBtn.innerText()).trim()
  await entityBtn.click()
  await expect(sheet(page).locator('.sheet-title')).toContainText(entityName)
  const backBtn = sheet(page).getByRole('button', { name: '返回上一层' })
  await expect(backBtn).toBeVisible()
  await backBtn.click()
  await expect(sheet(page).locator('.sheet-title')).toHaveText(firstProduct)
})

test('Blacklist Sheet: block, table dot, collision strip, edit note, manual add, undo toast, JSON export/import', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  await waitForWorkspace(page)

  // Quick-block row 1 subject
  await tableRows(page).first().locator('button.block-button').click()
  await expect(page.getByRole('button', { name: /我的黑名单 1 项/ })).toBeVisible()
  await expect(tableRows(page).first().locator('.blacklist-dot')).toBeVisible()

  // Search blocked entity -> collision alert strip appears
  const blockedName = await tableRows(page).first().locator('.cell-party').last().innerText()
  await headerSearch(page).fill(blockedName.trim())
  await expect(page.locator('.table-strip.is-danger')).toContainText('已在你的个人黑名单中')
  await page.getByRole('button', { name: '清空搜索' }).click()

  // Open Blacklist Sheet & inline edit note
  await page.getByRole('button', { name: /我的黑名单 1 项/ }).click()
  const blSheet = page.locator('.blacklist-sheet')
  await expect(blSheet).toBeVisible()
  await blSheet.locator('button[title="编辑备注"]').first().click()
  await blSheet.locator('textarea').fill('测试避坑备注')
  await blSheet.getByRole('button', { name: '保存备注' }).click()
  await expect(blSheet).toContainText('测试避坑备注')

  // Export JSON backup
  const dlPromise = page.waitForEvent('download')
  await sheet(page).getByRole('button', { name: '导出 JSON' }).click()
  const dl = await dlPromise
  const jsonText = await readFile((await dl.path())!, 'utf8')
  expect(jsonText).toContain('测试避坑备注')
  const backupPath = testInfo.outputPath('blacklist-backup.json')
  await writeFile(backupPath, jsonText, 'utf8')

  // Manual add custom entry
  await sheet(page).getByRole('button', { name: '手动添加' }).click()
  const addModal = page.locator('.geist-modal')
  await expect(addModal).toBeVisible()
  await addModal.locator('input').first().fill('测试自建小店')
  await addModal.locator('textarea').fill('手动备注')
  await addModal.getByRole('button', { name: '加入黑名单' }).click()
  await expect(addModal).toBeHidden()
  await expect(page.getByRole('button', { name: /我的黑名单 2 项/ })).toBeVisible()

  // Remove entry + Undo toast restores it
  await page.getByRole('button', { name: /我的黑名单 2 项/ }).click()
  await expect(blSheet).toBeVisible()
  await blSheet.getByRole('button', { name: /移出 测试自建小店/ }).click()
  await expect(page.getByRole('button', { name: /我的黑名单 1 项/ })).toBeVisible()
  const undoBtn = page
    .locator('[data-slot="toast"][data-front] .geist-toast-action')
    .filter({ hasText: '撤销' })
    .first()
  await expect(undoBtn).toBeVisible()
  await undoBtn.click()
  await expect(page.getByRole('button', { name: /我的黑名单 2 项/ })).toBeVisible()

  // Clear localStorage, reload on #/list (re-opens Blacklist Sheet empty), and import JSON backup cleanly
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page)).toContainText('共 0 项')

  await sheet(page).locator('input[type="file"]').setInputFiles(backupPath)
  const importModal = page.locator('.geist-modal')
  await expect(importModal).toBeVisible()
  await expect(importModal).toContainText(blockedName.trim())
  await importModal.getByRole('button', { name: /导入 1 项/ }).click()
  await expect(importModal).toBeHidden()
  await expect(page.getByRole('button', { name: /我的黑名单 1 项/ })).toBeVisible()
  await page.getByRole('button', { name: /我的黑名单 1 项/ }).click()
  await expect(page.locator('.blacklist-sheet')).toContainText('测试避坑备注')
})

test('filter toolbar: Scope segmented, 更多口径 (普通往来 excludes 受检 & shows caveat), dropdowns, Reset, CSV export', async ({
  page,
}) => {
  await page.goto('/')
  await waitForWorkspace(page)

  // Scope segmented controls
  await page.getByRole('radio', { name: '抽检不合格' }).click()
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(
    failedCount.toLocaleString('zh-CN'),
  )
  await page.getByRole('radio', { name: '涉案督办' }).click()
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(
    casesCount.toLocaleString('zh-CN'),
  )

  // 更多口径 -> 普通往来 disables 受检 role & 健康等级, shows caveat strip
  await selectMenuOption(page, '更多口径', /普通往来/)
  await expect(page.locator('.table-strip.is-warning')).toContainText('普通往来线索')
  const roleGroup = page.getByRole('radiogroup', { name: '按地区内的角色筛选' })
  await expect(roleGroup.getByRole('radio', { name: /^受检/ })).toBeDisabled()
  await expect(page.getByRole('combobox', { name: '健康等级' })).toBeDisabled()

  // Reset returns to defaults
  await page.locator('.active-filters-pill').click()
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(
    defaultMapCount.toLocaleString('zh-CN'),
  )

  // Combine 5 filters: 健康等级, 食品品类, 披露年份, 核对状态(待人工复核), 排序方式
  await selectMenuOption(page, '核对状态', /待人工复核/)
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(String(autoCount))
  await selectMenuOption(page, '健康等级', /重点关注/)
  await selectMenuOption(page, '食品品类', /^水产海鲜$/)
  await selectMenuOption(page, '披露年份', /^近三年$/)
  await selectMenuOption(page, '排序方式', /^最新披露$/)

  const resetPill = page.locator('.active-filters-pill')
  await expect(resetPill).toContainText('已筛选 5 项')
  await resetPill.click()
  await expect(resetPill).toHaveCount(0)
  await expect(page.locator('.table-toolbar .map-summary')).toContainText(
    defaultMapCount.toLocaleString('zh-CN'),
  )

  // Regional CSV export covers all matching rows with sources and excludes passing/personal markers
  await page.goto('/' + mapHash({ area: longgang, layer: 'store' }))
  await waitForWorkspace(page)
  const dlPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出 CSV' }).click()
  const dl = await dlPromise
  const csv = await readFile((await dl.path())!, 'utf8')
  expect(csv.trim().split('\r\n')).toHaveLength(longgangCount + 1)
  expect(csv).toContain('抽样编号')
  expect(csv).toContain('https://amr.sz.gov.cn/')
  expect(csv).toContain('禾承达')
  expect(csv).not.toMatch(/老碗会|个人标记|未证实涉及问题批次/)
})

test('legacy URL compatibility and fail-closed invalid/passing links', async ({ page }) => {
  // #/home?...
  await page.goto('/#/home?q=%E5%93%88%E5%B0%94%E6%BB%A8%E7%A6%8F%E6%B6%A6')
  await waitForWorkspace(page)
  await expect(headerSearch(page)).toHaveValue('哈尔滨福润')
  await expect(tableRows(page).first()).toContainText('哈尔滨福润食品')

  // #/downstream?...
  await page.goto('/#/downstream?scope=linked')
  await waitForWorkspace(page)
  await expect(page.getByRole('combobox', { name: '更多口径' })).toContainText('有供货依据')

  // #/events
  await page.goto('/#/events')
  await waitForWorkspace(page)
  await expect(page.getByRole('combobox', { name: '排序方式' })).toContainText('最新披露')

  // #/list
  await page.goto('/#/list')
  await expect(page.locator('.blacklist-sheet')).toBeVisible()
  await page.keyboard.press('Escape')

  // #/home/supplier/furun
  await page.goto('/#/home/supplier/furun')
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('.sheet-title')).toHaveText('哈尔滨福润食品')
  await page.keyboard.press('Escape')

  // #/health/... with secondary project & care=1
  await page.goto('/#/health/r-59adb70afe85?project=%E7%BB%B4%E7%94%9F%E7%B4%A0B2')
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page)).toContainText('0.915mg/每日')

  await page.goto('/#/health/r-59adb70afe85?care=1')
  await expect(sheet(page)).toBeVisible()
  await expect(sheet(page).locator('a[href="tel:120"]')).toBeVisible()

  // Fail-closed invalid / passing links
  for (const bad of ['/#/map?range=passed', '/#/home?proof=passed', '/#/health/does-not-exist']) {
    await page.goto(bad)
    await expect(page.locator('.empty h3')).toContainText('此链接没有可展示的风险记录')
  }
  await page.getByRole('button', { name: '查看全部风险记录' }).click()
  await waitForWorkspace(page)
})

test('offline standalone dist/blackcanteen.html loads map, search, detail, and blacklist with 0 network requests', async ({
  page,
  context,
}) => {
  const sent: string[] = []
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) sent.push(req.url())
  })
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/blackcanteen.html')).href)
  await waitForWorkspace(page)

  // Copy link button hidden on file:// protocol
  await expect(page.getByRole('button', { name: '复制链接' })).toHaveCount(0)

  // Multi-level embedded map loads offline
  await selectMenuOption(page, '地图省级地区', /^福建/)
  await selectMenuOption(page, '地图城市', /^福州/)
  await expect(page.locator('.map-polygons path.interactive').first()).toBeAttached()
  await page.getByRole('button', { name: '全国', exact: true }).click()

  // Search, detail sheet, and blacklist work offline
  await headerSearch(page).fill('哈尔滨福润')
  await expect(tableRows(page).first()).toContainText('哈尔滨福润食品')
  await tableRows(page).first().click()
  await expect(sheet(page)).toBeVisible()
  await sheet(page).getByRole('button', { name: /加入黑名单/ }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /我的黑名单 1 项/ })).toBeVisible()
  expect(sent).toEqual([])
})

test('About dialog disclosures default collapsed and non-drillable regions avoid empty ghost sub-maps', async ({
  page,
}, testInfo) => {
  // 1. About dialog: methodology, grade guide, and map notes all start collapsed
  await page.goto('/')
  await waitForWorkspace(page)
  await page.getByRole('button', { name: '数据说明' }).click()
  const modal = page.locator('.geist-modal')
  await expect(modal).toBeVisible()

  const gradeTrigger = modal.getByRole('button', { name: '健康影响等级怎么分？' })
  const methodTrigger = modal.getByRole('button', { name: '数据口径、分层风险与每日同步机制' })
  const mapTrigger = modal.getByRole('button', { name: '地图边界、隐私与离线使用说明' })
  await expect(gradeTrigger).toHaveAttribute('aria-expanded', 'false')
  await expect(methodTrigger).toHaveAttribute('aria-expanded', 'false')
  await expect(mapTrigger).toHaveAttribute('aria-expanded', 'false')

  await methodTrigger.click()
  await expect(methodTrigger).toHaveAttribute('aria-expanded', 'true')
  await expect(modal).toContainText('每日自动同步与待人工复核')
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()

  // 2. On Shandong + 福润: Linyi has no finer sub-area data, Rizhao drills into Juxian
  await page.goto('/' + mapHash({ area: '山东', q: '福润' }))
  await waitForWorkspace(page)
  await expect(tableRows(page)).toHaveCount(3)

  const linyiLabel = marker(page, '临沂')
  const rizhaoLabel = marker(page, '日照')
  await expect(linyiLabel).toBeVisible()
  await expect(rizhaoLabel).toBeVisible()

  const linyiBox = (await linyiLabel.boundingBox())!
  const linyiCenter = { x: linyiBox.x + linyiBox.width / 2, y: linyiBox.y + linyiBox.height / 2 }

  if (testInfo.project.name === 'desktop') {
    await page.mouse.move(linyiCenter.x, linyiCenter.y)
    const hoverCard = page.locator('.map-hover-card')
    await expect(hoverCard).toBeVisible()
    await expect(hoverCard).toContainText('临沂')
    await expect(hoverCard).toContainText('点击筛选该地区')
    await expect(hoverCard).not.toContainText('点击下钻')
    await expect(hoverCard.locator('.map-preview-product .geist-dot')).toHaveCount(0)
    await expect(hoverCard.locator('.map-preview-route .geist-pill')).toHaveCount(1)
  }

  // Clicking Linyi keeps area=山东 and toggles pick=临沂 in place
  await page.mouse.click(linyiCenter.x, linyiCenter.y)
  await expect(tableRows(page)).toHaveCount(2)
  await expect(page.getByRole('combobox', { name: '地图省级地区' })).toContainText('山东')
  await expect(page.getByRole('combobox', { name: '地图城市' })).toContainText('全部城市')
  await expect(page.locator('.map-polygons path[data-area="临沂"].selected')).toHaveCount(1)
  await expect(page.locator('.map-polygons path[data-area="日照"]')).toBeAttached()
  const pickedUrl = decodeURIComponent(page.url())
  expect(pickedUrl).toContain('area=山东')
  expect(pickedUrl).not.toContain('area=山东/临沂')
  expect(pickedUrl).toContain('pick=临沂')

  if (testInfo.project.name === 'desktop') {
    const pickedBox = (await linyiLabel.boundingBox())!
    await page.mouse.move(pickedBox.x + pickedBox.width / 2, pickedBox.y + pickedBox.height / 2)
    await expect(page.locator('.map-hover-card')).toContainText('点击取消筛选')
    await page.mouse.click(pickedBox.x + pickedBox.width / 2, pickedBox.y + pickedBox.height / 2)
  } else {
    await page.getByRole('button', { name: '清除框选' }).click()
  }
  await expect(tableRows(page)).toHaveCount(3)

  // Rizhao has county-level Juxian data: hover shows 点击下钻 and click drills into 山东/日照
  await expect(rizhaoLabel).toBeVisible()
  const rzBox = (await rizhaoLabel.boundingBox())!
  const rzCenter = { x: rzBox.x + rzBox.width / 2, y: rzBox.y + rzBox.height / 2 }
  if (testInfo.project.name === 'desktop') {
    await page.mouse.move(rzCenter.x, rzCenter.y)
    const hoverCard = page.locator('.map-hover-card')
    await expect(hoverCard).toBeVisible()
    await expect(hoverCard).toContainText('日照')
    await expect(hoverCard).toContainText('点击下钻')
  }
  await page.mouse.click(rzCenter.x, rzCenter.y)
  await expect(page.getByRole('combobox', { name: '地图城市' })).toContainText('日照')
  await expect(marker(page, '莒县')).toBeVisible()
  await expect(tableRows(page)).toHaveCount(1)

  // 3. Direct URL to #/map?area=山东/临沂&q=福润 stays on Shandong parent map focused & pinned on Linyi
  await page.goto('/' + mapHash({ area: '山东/临沂', q: '福润' }))
  await waitForWorkspace(page)
  await expect(tableRows(page)).toHaveCount(2)
  await expect(page.getByRole('combobox', { name: '地图省级地区' })).toContainText('山东')
  await expect(page.getByRole('combobox', { name: '地图城市' })).toContainText('临沂')
  await expect(page.getByRole('combobox', { name: '地图区县' })).toHaveCount(0)
  await expect(page.locator('.map-polygons path[data-area="临沂"].selected')).toHaveCount(1)
  await expect(page.locator('.map-polygons path[data-area="日照"]')).toBeAttached()
  await expect(marker(page, '临沂')).toBeVisible()
  await expect(marker(page, '临沂').locator('[data-role="store"]')).toBeVisible()
  await expect(page.locator('.atlas-scale-note')).toContainText('临沂 · 2 条记录仅公开至市级，保留上级视图')
})
