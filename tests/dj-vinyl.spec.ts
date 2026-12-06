import { expect, test } from '@playwright/test'

test('isolated DJ deck responds to controls and mini player', async ({ page }) => {
  await page.goto('/poc/dj-vinyl-player')
  await expect(page.getByRole('heading', { name: 'MUSIC', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Record collection' }).getByRole('button')).toHaveCount(6)
  await expect(page.locator('.dj-tattoos')).toHaveAttribute('src', '/music/f9716.png')
  await expect(page.locator('.tonearm')).toHaveCount(0)
  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.locator('.dj-lcd')).toBeVisible()
  await expect(page.locator('.dj-lcd time')).toHaveText('2025-07-30')
  await page.getByRole('button', { name: 'Repeat' }).click()
  await expect(page.getByRole('button', { name: 'Repeat' })).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.dj-tempo input').fill('115')
  const reset = page.getByRole('button', { name: 'Tempo reset' })
  await expect(reset).toHaveAttribute('data-normal', 'false')
  await reset.click()
  await expect(page.getByRole('slider', { name: 'Tempo', exact: true })).toHaveValue('100')
  await expect(reset).toHaveAttribute('data-normal', 'true')
  await page.getByRole('button', { name: 'Choose track' }).click()
  await page.locator('.dj-picker').getByRole('button', { name: 'LOWKEY' }).click()
  await expect(page.locator('.dj-display strong')).toHaveText('LOWKEY')
  await page.getByRole('navigation', { name: 'POC 07 pages' }).getByRole('button', { name: 'press' }).click()
  await expect(page).toHaveURL('/poc/dj-vinyl-player/press')
  await expect(page.getByRole('heading', { name: 'Press.' })).toBeVisible()
  const scroll = await page.evaluate(() => scrollY)
  await page.getByRole('button', { name: 'Open Now Playing' }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'expanded')
  await expect(page).toHaveURL('/poc/dj-vinyl-player/press')
  expect(await page.evaluate(() => scrollY)).toBe(scroll)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open Now Playing' })).toBeFocused()
  await expect(page.locator('body')).toHaveJSProperty('scrollWidth', await page.locator('body').evaluate(el => el.clientWidth))
})

test('four pads trigger immediate generated sounds', async ({ page }) => {
  await page.addInitScript(() => {
    let starts = 0
    const oscillatorStart = OscillatorNode.prototype.start
    const bufferStart = AudioBufferSourceNode.prototype.start
    OscillatorNode.prototype.start = function (...args) { starts++; return oscillatorStart.apply(this, args) }
    AudioBufferSourceNode.prototype.start = function (...args) { starts++; return bufferStart.apply(this, args) }
    Object.defineProperty(window, '__padStarts', { get: () => starts })
  })
  await page.goto('/poc/dj-vinyl-player')
  for (const name of ['KICK', 'SNARE', 'HI-HAT', 'CLAP']) await page.getByRole('button', { name, exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { __padStarts?: number }).__padStarts)).toBeGreaterThanOrEqual(4)
})
