import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'

async function scan(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag21a']).analyze()
  const summary = violations.map(v => ({
    rule: v.id, count: v.nodes.length,
    examples: [...new Set(v.nodes.map(n => n.failureSummary))].slice(0, 4),
    nodes: v.nodes.slice(0, 2).map(n => n.target),
  }))
  expect.soft(summary, name).toEqual([])
}

test('accessibility on the index, profile, selection form and personal list', async ({ page }) => {
  test.setTimeout(45_000)
  await page.goto('/')
  await page.locator('.catalog-card').first().waitFor()
  await scan(page, 'home')
  await page.getByRole('button', { name: /地区与城市/ }).click()
  await scan(page, 'regions')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '筛选条件' }).click()
  await scan(page, 'filters')
  await page.keyboard.press('Escape')
  await page.getByRole('searchbox').fill('哈尔滨福润')
  await page.getByRole('button', { name: '哈尔滨福润食品', exact: true }).click()
  await scan(page, 'supplier')
  await page.getByRole('button', { name: '批量拉黑' }).click()
  await scan(page, 'batch')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: /我的黑名单/ }).click()
  await scan(page, 'blacklist')
  await page.getByRole('button', { name: '手动添加' }).click()
  await scan(page, 'editor')
  await page.keyboard.press('Escape')
  await page.goto('/#/home?side=partner&partner=广东%2F深圳%2F龙岗区&proof=sampling')
  await page.locator('.filter-chip').first().waitFor()
  await scan(page, 'filtered merchants')
  await page.getByRole('button', { name: '查看溯源' }).first().click()
  await scan(page, 'merchant sample')
})

test('layout does not overflow at mobile, tablet and desktop breakpoints', async ({ page }, testInfo) => {
  test.setTimeout(45_000)
  await page.goto('/')
  await page.locator('.catalog-card').first().waitFor()
  const widths = testInfo.project.name === 'phone'
    ? [320, 350, 360, 375, 390, 412, 430, 480, 520, 521, 540, 580, 610, 611, 680]
    : [760, 761, 768, 820, 920, 1024, 1100, 1101, 1152, 1230, 1231, 1280, 1366, 1440, 1920]
  async function measure(label: string) {
    const issues = await page.evaluate(() => {
      const bad: string[] = []
      if (document.body.scrollWidth > innerWidth + 1) bad.push('page')
      const selectors = ['.mast-inner', '.mast-inner nav', '.mast-actions', '.toolbar', '.tools', '.tabs', '.views',
        '.card-top', '.card-bottom', '.identity p', '.link-row', '.chip', '.issue', '.search-box', '.suggestions',
        '.choices', '.geo-columns', '.connection-tools', '.record-details', '.result-actions', '.filters',
        '.modal-head', '.modal-foot', '.modal-scroll', '.page-title', '.archive-tools', '.list-actions', '.timeline-card']
      for (const el of document.querySelectorAll<HTMLElement>(selectors.join(','))) {
        if (el.offsetWidth && el.scrollWidth > el.clientWidth + 2) bad.push(el.className + ':' + el.textContent?.slice(0,14))
      }
      const rect = (s: string) => document.querySelector(s)?.getBoundingClientRect()
      const mast = rect('.mast-inner')
      const nav = rect('.mast-inner nav')
      const brand = rect('.wordmark')
      const actions = rect('.mast-actions')
      if (mast && nav && brand && actions && (nav.left < brand.right + 3 || nav.right + 3 > actions.left)) bad.push('navigation overlap')
      const art = rect('.hero-art')
      const copy = document.querySelector('.hero-copy > p')
      if (art && copy) {
        const range = document.createRange()
        range.selectNodeContents(copy)
        for (const line of range.getClientRects()) {
          if (line.right > art.left && line.top < art.bottom - 3) bad.push('illustration overlaps text')
        }
      }
      return [...new Set(bad)]
    })
    expect.soft(issues, label).toEqual([])
  }
  async function widthsCheck(label: string, sizes = widths) {
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 812 })
      await measure(label + ' @ ' + width)
    }
  }
  await widthsCheck('cards')
  await page.getByRole('button',{name:/^切换视图/}).click()
  await page.getByRole('button', { name: '列表视图' }).click()
  await widthsCheck('compact')
  await page.getByRole('button', { name: /^品牌与商户/ }).click()
  await widthsCheck('brands, compact')
  await page.getByRole('button',{name:/^切换视图/}).click()
  await page.getByRole('button', { name: '卡片视图' }).click()
  await widthsCheck('brands')
  const boundaries = testInfo.project.name === 'phone' ? [320, 350, 390, 440] : [761, 820, 991, 1080, 1200]
  await page.goto('/#/home?side=partner&partner=广东%2F深圳%2F龙岗区&proof=sampling')
  await page.locator('.filter-chip').first().waitFor()
  await widthsCheck('filtered', boundaries)
  await page.getByRole('button', { name: /地区与城市/ }).click()
  await widthsCheck('regions', boundaries)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '筛选条件' }).click()
  await widthsCheck('filters', boundaries)
  await page.keyboard.press('Escape')
  await page.goto('/#/home/supplier/fengshi')
  await page.locator('.record-details').first().waitFor()
  await widthsCheck('receipts', boundaries)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: '事件档案' }).click()
  await widthsCheck('archive', [320, 390, 570, 670, 865, 960, 1120, 1440])
  await page.getByRole('button', { name: /我的黑名单/ }).click()
  await widthsCheck('list', [320, 350, 390, 490, 700, 875, 900, 1200])
})

test('global chrome removes decorative heading dots and keeps masthead opaque', async ({ page }) => {
  for (const hash of ['/#/', '/#/downstream', '/#/map', '/#/events', '/#/list']) {
    await page.goto(hash)
    await expect(page.locator('.period')).toHaveCount(0)
    const mastBg = await page.locator('.masthead').evaluate(el => getComputedStyle(el).backgroundColor)
    expect(mastBg, hash).toMatch(/^rgb\(\d+,\s*\d+,\s*\d+\)$/)
  }
})
