import { expect, test } from '@playwright/test'

const route = '/poc/music-list-vinyl'
const official966 = 'https://www.youtube.com/watch?v=hpAs1ZFubUM'

test('reveals and retracts each vinyl on row hover without moving the row', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Hover requires a pointer that supports hover')
  await page.goto(route)
  await expect(page.getByRole('article')).toHaveCount(14)
  for (const row of await page.getByRole('article').all()) {
    await row.scrollIntoViewIfNeeded()
    const record = row.locator('.ml-record')
    const sleeve = row.locator('.ml-sleeve')
    const offset = () => record.evaluate(node => {
      const bounds = node.getBoundingClientRect()
      const sleeveBounds = node.parentElement!.getBoundingClientRect()
      return (bounds.left - sleeveBounds.left) / sleeveBounds.width
    })
    await page.mouse.move(1, 1)
    await expect.poll(offset).toBeCloseTo(0.0375, 2)
    const rowBox = await row.boundingBox()
    const sleeveBox = await sleeve.boundingBox()
    await row.getByRole('heading').hover()
    await expect.poll(offset).toBeCloseTo(93.48 / 160, 2)
    expect(await row.boundingBox()).toEqual(rowBox)
    expect(await sleeve.boundingBox()).toEqual(sleeveBox)
    await page.mouse.move(1, 1)
    await expect.poll(offset).toBeCloseTo(0.0375, 2)
  }
})

test('opens the selected record, follows a verified platform, and returns it to the sleeve', async ({ page, context, isMobile }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await context.route(official966, route => route.fulfill({ body: 'Official YouTube destination' }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Interactive Vinyl Platform Popup' }).click()
  await expect(page).toHaveURL(new RegExp(route + '$'))
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  const play = row.getByRole('button', { name: 'PLAY IT' })
  const disc = row.locator('.ml-record')
  await play.scrollIntoViewIfNeeded()
  const original = await disc.elementHandle()
  const width = (await disc.boundingBox())!.width
  const dialog = page.getByRole('dialog', { name: '966' })
  if (!isMobile) {
    await play.hover()
    await expect.poll(() => disc.evaluate(node => node.getBoundingClientRect().right -
      node.parentElement!.getBoundingClientRect().right)).toBeGreaterThan(75)
  }
  const rowBounds = await row.boundingBox()
  await page.screenshot({ path: info.outputPath('music-list.png') })
  if (isMobile) await play.tap()
  else await play.click()

  await play.evaluate(button => { for (let i = 0; i < 4; i++) button.click() })
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  expect(await row.boundingBox()).toEqual(rowBounds)
  expect(await original!.evaluate(node => node.parentElement?.className)).toBe('ml-disc-stage')
  await expect(dialog.locator('.ml-record img')).toHaveAttribute('src', '/music-list/c74cb.svg')
  const expanded = (await dialog.locator('.ml-record').boundingBox())!
  expect(expanded.width).toBeGreaterThan(width * 3)
  if (isMobile) expect(expanded.width / page.viewportSize()!.width).toBeCloseTo(0.88, 1)
  expect(Math.abs(expanded.x + expanded.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(14)
  const youtube = dialog.getByRole('link', { name: 'YouTube' })
  await expect(youtube).toHaveAttribute('href', official966)
  await expect(youtube).toHaveAttribute('target', '_blank')
  await expect(dialog.getByRole('link', { name: 'Spotify' })).toHaveAttribute('href', 'https://open.spotify.com/track/3PflE6uFFthNWVo0kgLUdX')
  for (const name of ['Apple Music', 'Anghami']) {
    await expect(dialog.getByRole('link', { name: name + ' Unavailable' })).toHaveAttribute('aria-disabled', 'true')
  }
  expect(await dialog.locator('.ml-platform img').evaluateAll(images =>
    images.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden')
  const offset = await page.evaluate(() => scrollY)
  if (!isMobile) {
    await page.mouse.wheel(0, 620)
    await youtube.hover()
  }
  expect(await page.evaluate(() => scrollY)).toBe(offset)
  await page.screenshot({ path: info.outputPath('vinyl-popup.png') })
  const newTab = context.waitForEvent('page')
  if (isMobile) await youtube.tap()
  else await youtube.click()
  const destination = await newTab
  await expect(destination).toHaveURL(official966)
  await destination.close()
  await dialog.getByRole('button', { name: 'Close platform selection' }).click()
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
  expect(await row.boundingBox()).toEqual(rowBounds)
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('')
  expect(await original!.evaluate(node => node.parentElement?.className)).toBe('ml-sleeve')
  expect((await disc.boundingBox())!.width).toBeCloseTo(width, 1)
  await expect.poll(() => disc.evaluate(node => node.getBoundingClientRect().right -
    node.parentElement!.getBoundingClientRect().right)).toBeLessThan(0)
  expect(errors).toEqual([])
})

test('supports keyboard focus cycling, Escape, backdrop dismissal, and a second artwork', async ({ page }) => {
  await page.goto(route)
  const play = page.getByRole('article', { name: 'S.A.U.D.I' }).getByRole('button')
  await play.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'S.A.U.D.I' })
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await expect(dialog.locator('.ml-record img')).toHaveAttribute('src', '/music-list/152d0.svg')
  const close = dialog.getByRole('button', { name: 'Close platform selection' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('link', { name: 'Anghami Unavailable' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('link', { name: 'YouTube' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await dialog.locator('.ml-backdrop').click({ position: { x: 5, y: 5 } })
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
})

test('honors reduced motion and handles closing during launch', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const play = page.getByRole('article', { name: 'AFA' }).getByRole('button')
  await play.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'AFA' })
  await expect(dialog).toHaveAttribute('data-phase', 'open', { timeout: 500 })
  await expect(dialog.getByRole('link', { name: 'Apple Music' })).toHaveAttribute('href', 'https://music.apple.com/us/song/1641366103')
  await expect(dialog.getByRole('link', { name: 'Anghami' })).toHaveAttribute('href', 'https://play.anghami.com/video/1074536263')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden({ timeout: 500 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
  await expect(page.locator('.ml-record-flight')).toHaveCount(0)
})
