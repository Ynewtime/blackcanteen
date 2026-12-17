import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AxeBuilder } from '@axe-core/playwright'
import { relationships, countBuyers, activeCount, covered } from '../src/downstream.ts'
import { suppliers } from '../src/data/index.ts'

const main = (page: Page) => page.locator('.flow-page')
const rows = (page: Page) => page.locator('.flow-row')
const results = (page: Page) => page.locator('.flow-actions [role=status]')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const csv = async (page: Page) => {
  const pending = page.waitForEvent('download')
  await button(page, '导出 CSV').click()
  return readFile(await (await pending).path(), 'utf8')
}

test('main navigation, status filters and actual scope of the downloadable list', async ({ page }) => {
  await page.goto('/')
  await button(page, '下游名单').click()
  await expect(page).toHaveURL(/#\/downstream$/)
  await expect(results(page)).toHaveText(relationships.length + ' 条供货关系 · ' + countBuyers(relationships) + ' 个下游名称')
  await expect(main(page)).not.toContainText('拉黑')
  await expect(main(page)).not.toContainText('抽检合格')
  await expect(page.locator('.flow-tools option').filter({ hasText: '全部供应商' })).toHaveCount(1)
  await expect(page.locator('select[aria-label="选择供应商"] option')).toHaveCount(suppliers.length + 1)
  await expect(rows(page)).toHaveCount(18)
  const raw = await csv(page)
  expect(raw.trim().split('\r\n')).toHaveLength(relationships.length + 1)
  expect(raw).not.toMatch(/大福来|拉黑|个人标记|抽检合格/)
  expect(raw).toContain('朝阳区季小强佰顺生鲜超市')
  for (const total of [42, 66, 90, relationships.length]) {
    await page.getByRole('button', { name: /查看更多（剩余/ }).click()
    await expect(rows(page)).toHaveCount(total)
  }
  await expect(page.locator('.flow-publisher a[href^="https://"][target="_blank"][rel*=noopener]')).toHaveCount(relationships.length)
  await expect(page.locator('.flow-tabs button').nth(1)).toContainText(String(activeCount))
  await page.locator('.flow-tabs button').nth(1).click()
  await expect(page.getByText('尚无可确认的当前供货')).toBeVisible()
  await expect(button(page,'导出 CSV')).toBeDisabled()
  await button(page,'查看已有供货记录').click()
  await page.getByRole('button', { name: /^曾停采/ }).click()
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('长椿路二店')
  await rows(page).locator('button').click()
  await expect(page.locator('.flow-proof')).toContainText('后续是否恢复采购未知')
  await button(page, '判定标准').click()
  await expect(page.getByRole('dialog')).toContainText('不能')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('search from home, verify a dated source and return from a supplier profile', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('海底捞')
  await page.locator('.flow-match').click()
  await expect(rows(page)).toHaveCount(1)
  await expect(page.locator('.flow-time')).toContainText('2026.05.13')
  await expect(page.locator('.supply-badge')).toHaveText('历史供货')
  await expect(page.locator('.flow-publisher a')).toHaveAttribute('href', /^https:\/\/www\.xunwu\.gov\.cn\//)
  await page.locator('.flow-customer button').click()
  await expect(page.locator('.flow-route')).toContainText('赣州巧耕人家农业发展有限公司')
  await expect(page.locator('.flow-proof')).toContainText('未公开采购主体')
  const firstPage = page.url()
  await button(page,'查看上游抽检档案').click()
  await expect(page.getByRole('dialog')).toContainText('脱氢乙酸')
  await expect(page.getByRole('dialog')).not.toContainText('海底捞')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(firstPage)
  await expect(page.locator('.flow-customer button')).toHaveAttribute('aria-expanded','true')
  await button(page, '该供应商全部下游').click()
  await expect(rows(page)).toHaveCount(3)
  await page.goBack()
  await expect(page.getByRole('searchbox')).toHaveValue('海底捞')
  await expect(rows(page)).toHaveCount(1)
  const sample = await csv(page)
  expect(sample.trim().split('\r\n')).toHaveLength(2)
  expect(sample).toContain('海底捞')
  expect(sample).not.toContain('探鱼')
  await page.goto('/#/home/supplier/longsheng')
  await page.locator('.directory-link').click()
  await expect(results(page)).toContainText('20 条供货关系')
  await expect(rows(page).first().locator('.flow-time')).toContainText('2026 年上半年')
  await expect(rows(page).first().locator('.flow-publisher a')).toHaveAttribute('href', /#page=69$/)
  await expect(main(page)).not.toContainText('大福来')
})

test('direct and indirect purchases, independent filters, deep links and records over time', async ({ page }) => {
  await page.goto('/#/downstream')
  const choose = async (name: string, value: string) => page.getByRole('combobox',{name}).selectOption(value)
  await choose('选择供应商','fengshi')
  await choose('下游地区','河南 · 郑州')
  await choose('下游业态','餐饮')
  await choose('下游排序','latest')
  await choose('时间依据','trade')
  await page.getByRole('button', { name: /^历史供货/ }).click()
  await page.getByRole('searchbox').fill('小邓 姜')
  const expected = page.url()
  await page.reload()
  await expect(page).toHaveURL(expected)
  await expect(page.getByRole('combobox',{name:'时间依据'})).toHaveValue('trade')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('那拉提西域餐饮店')
  await expect(rows(page)).toContainText('经中间商')
  await page.locator('.flow-customer button').click()
  await expect(page.locator('.flow-route')).toContainText('新郑市小邓蔬菜店')
  await expect(page.locator('.flow-proof')).toContainText('2025.09.04')
  await button(page, '重置').click()
  await expect(results(page)).toContainText(relationships.length + ' 条供货关系')
  await choose('选择供应商','jl-daiying')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('2026.01.12')
  await rows(page).locator('.flow-customer button').click()
  await expect(rows(page).locator('.flow-proof')).toHaveCount(5)
  await choose('选择供应商','furun')
  await expect(rows(page)).toHaveCount(4)
  await expect(rows(page).filter({hasText:'北京祥云彩旺'})).toContainText('供货日未披露')
  await expect(rows(page).filter({hasText:'临沂宝利'})).toContainText('2026.09.26')
  await expect(rows(page).filter({hasText:'日照福之源'})).toContainText('供货日未披露')
  await choose('时间依据','unknown')
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).filter({hasText:'临沂宝利'})).toHaveCount(0)
})

test('checking every supplier, including unconfirmed customers and filtered audit export', async ({ page }) => {
  await page.goto('/#/downstream')
  await page.getByRole('searchbox').fill('福州齐明')
  await expect(page.getByText('这家供应商的下游尚未确认')).toBeVisible()
  await expect(page.locator('.flow-check')).toContainText('巴浪鱼干')
  await page.getByRole('button', { name: /逐家核查/ }).click()
  const checks = page.locator('.flow-check')
  await expect(checks).toHaveCount(suppliers.length)
  await page.getByRole('button', { name: /未确认下游/ }).click()
  await expect(checks).toHaveCount(suppliers.length - covered)
  await expect(page.locator('.check-actions .trace-link')).toHaveCount(0)
  const data = await csv(page)
  expect(data.trim().split('\r\n')).toHaveLength(suppliers.length - covered + 1)
  expect(data).toContain('福州齐明食品有限公司')
  expect(data).not.toContain('哈尔滨福润食品有限公司')
  await page.reload()
  await expect(checks).toHaveCount(suppliers.length - covered)
  await page.getByRole('button',{name:/已查到下游/}).click()
  await expect(checks).toHaveCount(covered)
  await page.getByRole('searchbox').fill('赣州巧耕')
  await expect(checks).toHaveCount(1)
  await checks.locator('.trace-link').click()
  await expect(page).toHaveURL(/#\/downstream\?supplier=qiaogeng$/)
  await expect(rows(page)).toHaveCount(3)
  await page.goto('/#/downstream?view=reviews&status=history')
  await expect(page.getByText('名单链接的条件已失效')).toBeVisible()
  await button(page, '查看下游名单').click()
  await expect(rows(page)).toHaveCount(18)
})

test('share an exact filter link from a private session and handle blocked clipboard access', async ({ page, browser }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable:true, value: {
      writeText: async (text: string) => { document.documentElement.dataset.copied = text },
    } })
  })
  await page.goto('/')
  await button(page, '拉黑哈尔滨福润食品').click()
  await button(page, '下游名单').click()
  await page.getByRole('combobox',{name:'时间依据'}).selectOption('report')
  await page.getByRole('searchbox').fill('盒马')
  await button(page,'复制链接').click()
  const link = await page.locator('html').getAttribute('data-copied')
  expect(link).toBe(page.url())
  expect(link).not.toContain('furun')
  const independent = await browser.newPage()
  try {
    await independent.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable:true, value:undefined }))
    await independent.goto(link!)
    await expect(rows(independent)).toHaveCount(1)
    await expect(rows(independent).first()).toContainText('上海盒马物联网')
    await expect(button(independent,'我的黑名单 0 项')).toBeVisible()
    await button(independent,'复制链接').click()
    await expect(independent.getByRole('textbox',{name:'名单链接'})).toHaveValue(link!)
  } finally {
    await independent.close()
  }
})

test('the standalone file retains relationship search, citation paths and the audit', async ({ page, context }) => {
  await context.setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/blackcanteen.html')).href + '#/downstream?supplier=qiaogeng')
  await expect(rows(page)).toHaveCount(3)
  await expect(button(page,'复制链接')).toHaveCount(0)
  await page.getByRole('searchbox').fill('探鱼')
  await expect(rows(page)).toHaveCount(1)
  await page.locator('.flow-customer button').click()
  await expect(page.locator('.flow-proof a')).toHaveAttribute('href', /xunwu\.gov\.cn/)
  await page.getByRole('button', { name: /逐家核查/ }).click()
  await expect(page.locator('.flow-check')).toHaveCount(suppliers.length)
})

test('accessibility on supply records and the supplier audit', async ({ page }) => {
  test.setTimeout(45_000)
  for (const target of ['?supplier=fengshi', '?view=reviews', '?status=current']) {
    await page.goto('/#/downstream' + target)
    await main(page).waitFor()
    if (target.includes('supplier')) await page.locator('.flow-customer button').first().click()
    const {violations} = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
    expect.soft(violations.map(v => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),target).toEqual([])
  }
})

test('no navigation or directory overflow across narrow phones, tablets and wide desktops', async ({ page }, info) => {
  test.setTimeout(45_000)
  const widths = info.project.name === 'phone'
    ? [320, 350, 355, 356, 360, 375, 390, 430, 480, 520, 521, 539, 589, 590, 591, 610, 611, 645, 646]
    : [660, 680, 760, 761, 780, 800, 801, 820, 910, 990, 991, 1024, 1090, 1190, 1191, 1280, 1440]
  for (const target of ['', '?supplier=longsheng', '?view=reviews']) {
    await page.goto('/#/downstream' + target)
    await main(page).waitFor()
    if (target !== '?view=reviews') await page.locator('.flow-customer button').first().click()
    for (const width of widths) {
      await page.setViewportSize({width, height: 844})
      const issues = await page.evaluate(() => {
        const bad = new Set<string>()
        if (document.body.scrollWidth > innerWidth + 1) bad.add('page')
        const selectors = ['.mast-inner','.mast-actions','.flow-tools','.flow-title','.flow-tabs','.flow-intro',
          '.flow-actions','.flow-check','.check-company','.check-sources','.flow-columns','.flow-customer','.flow-details',
          '.flow-time','.flow-producer','.flow-route','.flow-proof','.flow-publisher','.flow-state','.flow-jump']
        document.querySelectorAll<HTMLElement>(selectors.join(',')).forEach(el => {
          if (el.clientWidth && el.scrollWidth > el.clientWidth + 2) bad.add(el.className)
        })
        const rect = (s:string) => document.querySelector(s)!.getBoundingClientRect()
        const nav = rect('.mast-inner nav')
        if (nav.left < rect('.wordmark').right + 3 || nav.right + 3 > rect('.mast-actions').left) bad.add('navigation')
        const header = document.querySelector('.flow-head')
        if (header && (header.clientWidth === 0) !== (innerWidth <= 760)) bad.add('table header')
        return [...bad]
      })
      expect.soft(issues,target + ' @ ' + width).toEqual([])
    }
  }
})
