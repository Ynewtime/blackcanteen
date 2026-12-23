// Local visual review, with small JPEGs only. Usage: bun tests/preview.ts 1440 390
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const directory = join(tmpdir(), 'blackcanteen-views')
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ headless: true })
try {
  for (const input of Bun.argv.slice(2)) {
    const [size, path, action] = input.split(':')
    const [width, height = width < 500 ? 844 : 960] = size.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height }, locale: 'zh-CN' })
    page.on('pageerror', error => console.error(error.message))
    await page.goto((Bun.env.PREVIEW ?? 'http://127.0.0.1:5184/') + (path ? '#/' + path : ''), { waitUntil: 'networkidle' })
    if (action === 'open') await page.locator('.map-leaf:visible, .rail-two button:visible, .chron-open:visible').first().click()
    if (action === 'stage') await page.locator('.trace-stage, .chronology').first().evaluate(el => el.scrollIntoView({ block: 'start' }))
    if (action === 'tools') await page.locator('.flow-filter-toggle').click()
    if (action === 'flow') await page.locator('.flow-customer button').first().click()
    if (action === 'list') {
      if (await page.getByRole('button', { name: /^切换视图/ }).isVisible()) await page.getByRole('button', { name: /^切换视图/ }).click()
      await page.getByRole('button', { name: '列表视图' }).click()
    }
    if (action === 'views') await page.getByRole('button', { name: /^切换视图/ }).click()
    if (action === 'states') await page.getByRole('button', { name: /^供货状态/ }).click()
    if (action === 'brands') await page.getByRole('button', { name: /品牌与商户 \d+|品牌与商户\d+/ }).click()
    if (action === 'batch') await page.getByRole('button', { name: '批量拉黑' }).click()
    if (action === 'edit') await page.getByRole('button', { name: '手动添加' }).click()
    if (action === 'info') await page.getByRole('button', { name: '数据说明' }).click()
    if (action === 'search') await page.getByRole('searchbox').fill('禾承达')
    if (action === 'region') {
      await page.getByRole('button', { name: '地区与城市' }).click()
      await page.getByRole('button', { name: '广东', exact: true }).click()
    }
    if (action === 'filter') await page.getByRole('button', { name: '筛选条件' }).click()
    if (action === 'miyun') await page.getByRole('searchbox').fill('密云')
    if (action === 'empty') await page.getByRole('searchbox').fill('未收录的生鲜店')
    if (action === 'saved') {
      await page.getByRole('button', { name: '拉黑哈尔滨福润食品', exact: true }).click()
      await page.getByRole('button', { name: '拉黑山东龙盛食品' }).click()
      await page.getByRole('button', { name: /我的黑名单/ }).click()
    }
    await page.evaluate(() => document.fonts.ready)
    const filename = join(directory, input.replaceAll(/[^a-z0-9-]+/gi, '_') + '.jpg')
    const metrics = await page.evaluate(() => ({
      layout: [innerWidth, document.body.scrollWidth, document.body.scrollHeight],
      clipped: [...document.querySelectorAll('h1,h2,h3,.card-title,.chip,.tools,.link-row,.card-top')]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent),
    }))
    await page.screenshot({ path: filename, type: 'jpeg', quality: 85, animations: 'disabled', scale: 'css' })
    console.log(filename, JSON.stringify(metrics))
    await page.close()
  }
} finally {
  await browser.close()
}
