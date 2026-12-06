import { defineConfig, devices } from '@playwright/test'

const local = !process.env.POC_URL
const previewPort = process.env.POC_PREVIEW_PORT || '42817'
const previewUrl = 'http://127.0.0.1:' + previewPort
const channel = process.env.POC_BROWSER || 'msedge'

export default defineConfig({
  testDir: './tests',
  workers: 1,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.POC_URL || previewUrl,
    video: process.env.POC_RECORD ? 'on' : 'off',
  },
  webServer: local ? { command: 'npm run preview -- --host 127.0.0.1 --port ' + previewPort + ' --strictPort', url: previewUrl } : undefined,
  projects: [
    { name: 'desktop', use: { channel, viewport: { width: 1440, height: 1050 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], channel, defaultBrowserType: 'chromium', deviceScaleFactor: 1 } },
    ...(process.env.POC_WEBKIT ? [{
      name: 'mobile-webkit',
      testMatch: ['**/tonearm-touch.spec.ts', '**/global-vinyl.spec.ts'],
      use: { ...devices['iPhone 13'], browserName: 'webkit' as const },
    }] : []),
  ],
})
