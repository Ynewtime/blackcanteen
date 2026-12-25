import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mapHash } from '../src/atlas.ts'

async function scanAxe(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const summary = violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    count: v.nodes.length,
    targets: v.nodes.slice(0, 3).map((n) => n.target),
    summary: v.nodes[0]?.failureSummary?.slice(0, 220),
  }))
  expect.soft(summary, label).toEqual([])
}

test('WCAG 2.1 AA axe scan across workspace, Detail Sheet, Command Palette, Blacklist Sheet, About Dialog, and Map Fullscreen', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await page.goto('/')
  await page.locator('.map-polygons path[data-area]').first().waitFor()
  await page.locator('.data-table tbody tr').first().waitFor()

  // 1. Initial workspace (block 1 row so .blacklist-dot is also scanned!)
  await page.locator('.data-table tbody tr').first().locator('button.block-button').click()
  await expect(page.locator('.data-table tbody tr').first().locator('.blacklist-dot')).toBeVisible()
  await scanAxe(page, 'workspace')

  // 2. Detail Sheet — Record Inspector (检验结果 + 吃过怎么办) & Entity Profile
  await page.locator('.data-table tbody tr').first().click()
  const sheet = page.locator('.geist-sheet')
  await expect(sheet).toBeVisible()
  await scanAxe(page, 'detail-sheet-results')

  await sheet.getByRole('radio', { name: '吃过怎么办' }).click()
  await expect(sheet.locator('a[href="tel:120"]')).toBeVisible()
  await scanAxe(page, 'detail-sheet-care')

  await sheet.locator('.provenance-name-btn').first().click()
  await expect(sheet.getByRole('button', { name: '返回上一层' })).toBeVisible()
  await scanAxe(page, 'detail-sheet-entity')

  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()

  // 3. Command Palette (⌘K)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.locator('.geist-cmd-dialog')).toBeVisible()
  await scanAxe(page, 'command-palette')
  await page.keyboard.press('Escape')
  await expect(page.locator('.geist-cmd-dialog')).toBeHidden()

  // 4. Blacklist Sheet (with item)
  await page.getByRole('button', { name: /我的黑名单/ }).click()
  await expect(page.locator('.blacklist-sheet')).toBeVisible()
  await scanAxe(page, 'blacklist-sheet')
  await page.keyboard.press('Escape')
  await expect(page.locator('.blacklist-sheet')).toBeHidden()

  // 5. About / Data & Methodology Dialog
  await page.getByRole('button', { name: '数据说明' }).click()
  await expect(page.locator('.geist-modal')).toBeVisible()
  await scanAxe(page, 'about-dialog')
  await page.keyboard.press('Escape')
  await expect(page.locator('.geist-modal')).toBeHidden()

  // 6. Map Fullscreen expanded mode
  await page.getByRole('button', { name: '全屏查看地图' }).click()
  await expect(page.locator('.map-card.is-fullscreen')).toBeVisible()
  await scanAxe(page, 'map-fullscreen')
  await page.keyboard.press('Escape')
  await expect(page.locator('.map-card.is-fullscreen')).toHaveCount(0)
})

test('multi-breakpoint responsive layout has zero horizontal overflow and zero overlapping map labels', async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000)
  const widths =
    testInfo.project.name === 'phone' ? [320, 375, 390, 480] : [768, 1024, 1280, 1440]

  for (const area of ['', '广东/深圳/龙岗区']) {
    await page.goto('/' + (area ? mapHash({ area }) : ''))
    await page.locator('.map-polygons path[data-area]').first().waitFor()
    await page.locator('.data-table tbody tr').first().waitFor()

    for (const width of widths) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 })
      // Wait for ResizeObserver to synchronize SVG viewBox with the new stage width
      await page.waitForFunction(() => {
        const stage = document.querySelector<HTMLElement>('.atlas-stage')
        const svg = document.querySelector<SVGSVGElement>('svg.atlas-drawing')
        if (!stage || !svg) return false
        return Math.abs(svg.viewBox.baseVal.width - stage.clientWidth) <= 2
      })
      const issues = await page.evaluate(async () => {
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        )
        const bad: string[] = []
        if (document.documentElement.scrollWidth > window.innerWidth + 1) {
          bad.push(`docOverflow:${document.documentElement.scrollWidth}>${window.innerWidth}`)
        }
        if (document.body.scrollWidth > window.innerWidth + 1) {
          bad.push(`bodyOverflow:${document.body.scrollWidth}>${window.innerWidth}`)
        }
        // Check header & toolbar don't clip horizontally
        for (const sel of ['.header-inner', '.map-card-head', '.table-toolbar', '.site-footer']) {
          const el = document.querySelector<HTMLElement>(sel)
          if (el && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) {
            bad.push(`clipped:${sel}`)
          }
        }
        // Check visible map label rects do not overlap each other
        const rects = [...document.querySelectorAll('.geo-label rect')]
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.width > 0 && r.height > 0)
        for (let i = 0; i < rects.length; i++) {
          for (let j = 0; j < i; j++) {
            const a = rects[i]
            const b = rects[j]
            if (a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top) {
              bad.push('overlapping-map-labels')
              break
            }
          }
        }
        return [...new Set(bad)]
      })
      expect.soft(issues, `${area || '全国'} @ ${width}px`).toEqual([])
    }
  }
})
