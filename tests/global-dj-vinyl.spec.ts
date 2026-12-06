import { test, expect } from '@playwright/test'

test('global DJ page keeps playback and route while opening the deck', async ({ page }, info) => {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio
    Object.defineProperty(window, 'Audio', { value: function (...args: ConstructorParameters<typeof Audio>) {
      (window as Window & { __audioInstances?: number }).__audioInstances = ((window as Window & { __audioInstances?: number }).__audioInstances ?? 0) + 1
      return new NativeAudio(...args)
    } })
  })
  await page.goto('/poc/global-dj-vinyl-player')
  await expect(page.getByRole('heading', { name: /Global Vinyl/ })).toBeVisible()
  await page.getByRole('link', { name: 'Explore the records' }).click()
  await expect(page).toHaveURL(/\/poc\/global-dj-vinyl-player\/music$/)
  await expect(page.locator('.dj-deck')).toBeVisible()
  await page.locator('.dj-deck').screenshot({ path: `artifacts/poc061-deck-${info.project.name}.png` })
  await expect(page.getByRole('button', { name: 'Power' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Repeat' }).click()
  await expect(page.getByRole('button', { name: 'Repeat' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'View' }).click()
  await expect(page.locator('.dj-lcd')).toBeVisible()
  await page.getByRole('button', { name: 'Tempo reset' }).click()
  await expect(page.getByRole('slider', { name: 'Tempo' })).toHaveValue('100')
  await page.getByRole('button', { name: 'Play', exact: true }).first().click()
  await page.getByRole('link', { name: 'fashion', exact: true }).click()
  await expect(page).toHaveURL(/\/fashion$/)
  await expect(page.getByRole('heading', { name: 'FASHION' })).toBeVisible()
  const scrollBeforePopup = await page.evaluate(() => scrollY)
  await page.getByRole('button', { name: 'Open Now Playing' }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'expanded')
  await expect(page.locator('.dj-deck')).toBeInViewport()
  await page.screenshot({ path: `artifacts/poc061-popup-${info.project.name}.png` })
  await expect(page).toHaveURL(/\/fashion$/)
  await page.getByRole('button', { name: 'Minimize Now Playing' }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'mini')
  expect(Math.abs(await page.evaluate(() => scrollY) - scrollBeforePopup)).toBeLessThan(2)
  expect(await page.evaluate(() => (window as Window & { __audioInstances?: number }).__audioInstances)).toBe(1)
})
