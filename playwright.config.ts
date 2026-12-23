import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 20_000,
  expect: { timeout: 4_000 },
  fullyParallel: true,
  workers: 3,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:5184',
    locale: 'zh-CN',
    browserName: process.env.PW_WEBKIT === '1' ? 'webkit' : 'chromium',
    reducedMotion: 'reduce',
    actionTimeout: 5_000,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'bun run preview -- --host 127.0.0.1 --port 5184 --strictPort',
    url: 'http://127.0.0.1:5184',
    reuseExistingServer: false,
  },
})
