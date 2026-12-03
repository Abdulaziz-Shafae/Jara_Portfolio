import { defineConfig, devices } from '@playwright/test'

const local = !process.env.POC_URL

export default defineConfig({
  testDir: './tests',
  workers: 1,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.POC_URL || 'http://127.0.0.1:42817',
    channel: process.env.POC_BROWSER || 'msedge',
    video: process.env.POC_RECORD ? 'on' : 'off',
  },
  webServer: local ? { command: 'npm run preview -- --host 127.0.0.1 --port 42817 --strictPort', url: 'http://127.0.0.1:42817' } : undefined,
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 1050 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium', deviceScaleFactor: 1 } },
  ],
})
