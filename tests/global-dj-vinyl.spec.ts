import { test, expect } from '@playwright/test'

test('the same vinyl surface is used on the platter, floating and in the popup', async ({ page }, info) => {
  await page.goto('/poc/global-dj-vinyl-player/music')
  const record = page.locator('.dj-shared-record')
  const original = await record.elementHandle()
  const capture = async (state: string) => {
    await expect(record).toHaveAttribute('data-presentation', state)
    await expect(record).not.toHaveAttribute('data-travelling', 'true')
    expect(await record.evaluate((node, first) => node === first, original)).toBe(true)
    await record.locator('.dj-label img').evaluate((image: HTMLImageElement) => image.decode())
    await record.screenshot({ path: `artifacts/poc061-vinyl-${state}-${info.project.name}.png` })
    return record.evaluate(node => {
      const width = node.getBoundingClientRect().width
      const ratio = (selector: string) => Math.round(node.querySelector(selector)!.getBoundingClientRect().width / width * 100)
      return [ratio('.dj-label'), ratio('.dj-spindle'), ratio('.dj-grooves'),
        getComputedStyle(node.querySelector('.dj-disc')!).transform,
        getComputedStyle(node.querySelector('.dj-mounted-reflection')!).backgroundImage]
    })
  }
  const platter = await capture('inline')
  await page.getByRole('link', { name: 'fashion', exact: true }).click()
  expect(await capture('mini')).toEqual(platter)
  await page.getByRole('button', { name: 'Open Now Playing' }).click()
  expect(await capture('expanded')).toEqual(platter)
})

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
  await expect(page.locator('.dj-deck')).not.toBeInViewport()
  await expect(page.getByRole('button', { name: 'Tempo reset' })).not.toBeInViewport()
  const popup = page.locator('.global-player-dock .panel')
  const reference = await page.context().newPage()
  await reference.goto('/poc/global-vinyl-player/press')
  await reference.getByRole('button', { name: 'Open Now Playing' }).click()
  const original = reference.locator('.global-player-dock .panel')
  await expect(original).toBeVisible()
  await Promise.all([page.evaluate(() => document.fonts.ready.then(() => true)), reference.evaluate(() => document.fonts.ready.then(() => true))])
  expect((await popup.boundingBox())!.width).toBe((await original.boundingBox())!.width)
  expect((await popup.boundingBox())!.height).toBe((await original.boundingBox())!.height)
  await original.screenshot({ path: `artifacts/poc061-popup-reference-${info.project.name}.png` })
  await popup.screenshot({ path: `artifacts/poc061-popup-restored-${info.project.name}.png` })
  await reference.close()
  await page.screenshot({ path: `artifacts/poc061-popup-${info.project.name}.png` })
  await expect(page).toHaveURL(/\/fashion$/)
  await page.getByRole('button', { name: 'Minimize Now Playing' }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'mini')
  expect(Math.abs(await page.evaluate(() => scrollY) - scrollBeforePopup)).toBeLessThan(2)
  await page.getByRole('link', { name: 'music', exact: true }).click()
  await expect(page.locator('.dj-shared-record')).toHaveAttribute('data-presentation', 'inline')
  await expect(page.locator('.dj-shared-record')).toBeInViewport()
  expect(await page.evaluate(() => (window as Window & { __audioInstances?: number }).__audioInstances)).toBe(1)
})

test('rapid popup opening after navigation starts the record inside the viewport', async ({ page }) => {
  await page.goto('/poc/global-dj-vinyl-player/music')
  await page.getByRole('link', { name: 'fashion', exact: true }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'mini')
  await page.getByRole('button', { name: 'Open Now Playing' }).click()
  const record = page.locator('.dj-shared-record')
  await expect(record).toHaveAttribute('data-presentation', 'expanded')
  const bounds = await record.boundingBox()
  expect(bounds).not.toBeNull()
  expect(bounds!.y).toBeLessThan(await page.evaluate(() => innerHeight))
  expect(bounds!.y + bounds!.height).toBeGreaterThan(0)
})

test('popup record aligns after resizing during its transition', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 })
  await page.goto('/poc/global-dj-vinyl-player/music')
  await page.getByRole('link', { name: 'fashion', exact: true }).click()
  await expect(page.locator('.global-player-dock')).toHaveAttribute('data-presentation', 'mini')
  await page.getByRole('button', { name: 'Open Now Playing' }).click()
  await page.setViewportSize({ width: 390, height: 844 })
  const record = page.locator('.dj-shared-record')
  const target = page.locator('.global-player-dock .global-vinyl')
  await expect(record).not.toHaveAttribute('data-travelling', 'true')
  await expect.poll(async () => {
    const [a, b] = await Promise.all([record.boundingBox(), target.boundingBox()])
    return a && b ? Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width)) : Infinity
  }).toBeLessThan(1)
})

