import { expect, test } from '@playwright/test'
import { chapters } from '../src/musicListTracks'

const route = '/poc/music-list-vinyl'
const official966 = 'https://www.youtube.com/watch?v=hpAs1ZFubUM'
const spotify966 = 'https://open.spotify.com/track/3PflE6uFFthNWVo0kgLUdX'

test('reveals and retracts each vinyl on row hover without moving the row', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Hover requires a pointer that supports hover')
  test.setTimeout(60_000)
  await page.goto(route)
  await page.evaluate(() => document.fonts.ready)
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
    await expect.poll(offset, { intervals: [50, 100] }).toBeCloseTo(0.25, 3)
    const rowBox = await row.boundingBox()
    const sleeveBox = await sleeve.boundingBox()
    const textBox = await row.locator('.ml-track').boundingBox()
    const yearBox = await row.locator('.ml-year').boundingBox()
    await row.getByRole('heading').hover()
    await expect.poll(offset, { intervals: [50, 100] }).toBeCloseTo(93.48 / 160, 3)
    expect(await row.boundingBox()).toEqual(rowBox)
    expect(await sleeve.boundingBox()).toEqual(sleeveBox)
    expect(await row.locator('.ml-year').boundingBox()).toEqual(yearBox)
    expect((await row.locator('.ml-track').boundingBox())!.x - textBox!.x).toBeCloseTo(sleeveBox!.width * .33425, 0)
    await page.mouse.move(1, 1)
    await expect.poll(offset, { intervals: [50, 100] }).toBeCloseTo(0.25, 3)
    expect((await row.locator('.ml-track').boundingBox())!.x).toBeCloseTo(textBox!.x, 0)
  }
})

test('reverses an in-progress reveal with the same text displacement on every frame', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Hover requires a pointer that supports hover')
  await page.goto(route)
  await page.evaluate(() => document.fonts.ready)
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  await row.scrollIntoViewIfNeeded()
  await page.mouse.move(1, 1)
  const sample = () => row.evaluate(el => {
    const bounds = (selector: string) => el.querySelector(selector)!.getBoundingClientRect()
    const sleeve = bounds('.ml-sleeve')
    return { reveal: bounds('.ml-record').left - sleeve.left - sleeve.width / 4,
      gap: bounds('.ml-track').left - bounds('.ml-record').right }
  })
  const baseline = await sample()
  await row.getByRole('button', { name: 'Play', exact: true }).hover()
  await expect.poll(async () => (await sample()).reveal, { intervals: [16, 20] }).toBeGreaterThan(10)
  const outgoing = await sample()
  await page.mouse.move(1, 1)
  const reversal = await sample()
  expect(Math.abs(reversal.reveal - outgoing.reveal)).toBeLessThan(24)
  expect(reversal.reveal).toBeGreaterThan(0)
  expect(reversal.gap).toBeCloseTo(baseline.gap, 1)
  await row.getByRole('button', { name: 'Play', exact: true }).hover()
  await expect.poll(async () => (await sample()).reveal).toBeCloseTo(53.48, 0)
  expect((await sample()).gap).toBeCloseTo(baseline.gap, 1)
})

test('matches the updated catalog and uses each original cover for its circular center label', async ({ page }) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['01SAUDI FOCUS', '02STORIES', '03SHOWS', '04BRANDS'])
  const rows = page.getByRole('article')
  await expect(rows).toHaveCount(14)
  expect(await rows.locator('h3').allTextContents()).toEqual([
    'S.A.U.D.I', '966', 'JEDDAH CITY', '3ARABIYA', '966', 'AFA', 'BAKTOM', '3ADI',
    'FEESH', '3ARABIYA', 'MAKANI', 'MORALS', 'مدرسة الروابي', 'JEET - LIPTON ICE TEA',
  ])
  await expect(page.getByRole('link', { name: 'Read the story' })).toHaveCount(10)
  for (const row of await rows.all()) {
    const play = row.getByRole('button', { name: 'Play', exact: true })
    await expect(play.locator('img')).toHaveAttribute('src', '/music-list/f2ca3.svg')
    const cover = await row.locator('.ml-cover').getAttribute('src')
    await play.scrollIntoViewIfNeeded()
    const smallLabel = row.locator('.ml-label')
    await expect(smallLabel).toHaveCSS('opacity', '1')
    await expect(smallLabel).toHaveCSS('border-radius', '50%')
    await expect(smallLabel.locator('img')).toHaveAttribute('src', cover!)
    await expect(row.locator('.ml-record > img')).toHaveCSS('mask-image', /radial-gradient/)
    const resting = await row.locator('.ml-record').evaluate(el => {
      const sleeve = el.parentElement!.getBoundingClientRect()
      const record = el.getBoundingClientRect()
      return (record.left - sleeve.left) / sleeve.width
    })
    expect(resting).toBeCloseTo(.25, 2)
    await play.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toHaveAttribute('data-phase', 'open')
    const track = chapters.flatMap(chapter => chapter.tracks)[await row.evaluate(el =>
      [...document.querySelectorAll('.ml-row')].indexOf(el))]
    const links = dialog.getByRole('link')
    const expected = Object.values(track.links ?? {})
    await expect(links).toHaveCount(expected.length)
    expect((await links.evaluateAll(nodes => nodes.map(node => (node as HTMLAnchorElement).href))).sort()).toEqual(expected.sort())
    if (!expected.length) await expect(dialog.getByText('No verified listening links for this track.')).toBeVisible()
    const label = dialog.locator('.ml-label')
    const labelImage = label.locator('img')
    await expect(labelImage).toHaveAttribute('src', cover!)
    await labelImage.evaluate(image => (image as HTMLImageElement).decode())
    await expect(labelImage).toHaveCSS('object-fit', 'cover')
    await expect(label).toHaveCSS('border-radius', '50%')
    await expect(label).toHaveCSS('overflow', 'hidden')
    const art = (await label.boundingBox())!
    const record = (await dialog.locator('.ml-record').boundingBox())!
    expect(art.width).toBeCloseTo(art.height, 1)
    expect(art.width / record.width).toBeCloseTo(.36, 2)
    expect(art.x + art.width / 2).toBeCloseTo(record.x + record.width / 2, 1)
    expect(art.y + art.height / 2).toBeCloseTo(record.y + record.height / 2, 1)
    for (const [index, logo] of (await links.all()).entries()) {
      const box = (await logo.boundingBox())!
      const angle = index * 2 * Math.PI / expected.length
      expect(box.x + box.width / 2).toBeCloseTo(record.x + record.width * (.5 + .33 * Math.sin(angle)), 0)
      expect(box.y + box.height / 2).toBeCloseTo(record.y + record.height * (.5 - .33 * Math.cos(angle)), 0)
      expect(box.x + box.width <= art.x || box.x >= art.x + art.width ||
        box.y + box.height <= art.y || box.y >= art.y + art.height).toBe(true)
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('opens the selected record, follows a verified platform, and returns it to the sleeve', async ({ page, context, isMobile }, info) => {
  test.setTimeout(60_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await context.route(spotify966, route => route.fulfill({ body: 'Verified Spotify destination' }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Interactive Vinyl Platform Popup' }).click()
  await expect(page).toHaveURL(new RegExp(route + '$'))
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  const play = row.getByRole('button', { name: 'Play', exact: true })
  const disc = row.locator('.ml-record')
  await play.scrollIntoViewIfNeeded()
  await page.locator('.ml-chapter').first().locator('.ml-cover').evaluateAll(covers =>
    Promise.all(covers.map(cover => (cover as HTMLImageElement).decode())))
  const original = await disc.elementHandle()
  const sampleArtwork = () => original!.evaluateHandle(record => {
    const frames: { width: number; opacity: string; src: string | null }[] = []
    const start = performance.now()
    function sample(now: number) {
      const label = record.querySelector('.ml-label')!
      frames.push({ width: record.getBoundingClientRect().width, opacity: getComputedStyle(label).opacity,
        src: label.querySelector('img')!.getAttribute('src') })
      if (now - start < 4_500) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return frames
  })
  const width = (await disc.boundingBox())!.width
  const dialog = page.getByRole('dialog', { name: '966' })
  if (!isMobile) {
    await play.hover()
    await expect.poll(() => disc.evaluate(node => node.getBoundingClientRect().right -
      node.parentElement!.getBoundingClientRect().right)).toBeGreaterThan(75)
  }
  const rowBounds = await row.boundingBox()
  await page.screenshot({ path: info.outputPath('music-list.png') })
  const opening = await sampleArtwork()
  if (isMobile) await play.tap()
  else await play.click()

  await play.evaluate(button => { for (let i = 0; i < 4; i++) button.click() })
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  expect(await row.boundingBox()).toEqual(rowBounds)
  expect(await original!.evaluate(node => node.parentElement?.className)).toBe('ml-disc-stage')
  await expect(dialog.locator('.ml-record > img')).toHaveAttribute('src', '/music-list/c74cb.svg')
  const expanded = (await dialog.locator('.ml-record').boundingBox())!
  expect(expanded.width).toBeGreaterThan(width * 3)
  async function expectArtworkDuringFlight(frames: Awaited<ReturnType<typeof sampleArtwork>>) {
    const inFlight = (await frames.jsonValue()).filter(frame => frame.width > width + 5 && frame.width < expanded.width - 5)
    expect(inFlight.length).toBeGreaterThan(0)
    expect(inFlight.every(frame => frame.opacity === '1' && frame.src === '/music-list/b230d.png')).toBe(true)
  }
  await expectArtworkDuringFlight(opening)
  if (isMobile) expect(expanded.width / page.viewportSize()!.width).toBeCloseTo(0.88, 1)
  expect(Math.abs(expanded.x + expanded.width / 2 - page.viewportSize()!.width / 2)).toBeLessThan(14)
  const youtube = dialog.getByRole('link', { name: 'YouTube' })
  await expect(youtube).toHaveAttribute('href', official966)
  await expect(youtube).toHaveAttribute('target', '_blank')
  const spotify = dialog.getByRole('link', { name: 'Spotify' })
  await expect(spotify).toHaveAttribute('href', spotify966)
  await expect(dialog.getByRole('link')).toHaveCount(2)
  expect(await dialog.locator('.ml-platform img').evaluateAll(images =>
    images.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden')
  const offset = await page.evaluate(() => scrollY)
  if (!isMobile) {
    await page.mouse.wheel(0, 620)
    await spotify.hover()
  }
  expect(await page.evaluate(() => scrollY)).toBe(offset)
  await page.screenshot({ path: info.outputPath('vinyl-popup.png') })
  const newTab = context.waitForEvent('page')
  const elapsed = Date.now()
  if (isMobile) await spotify.tap()
  else await spotify.click()
  const destination = await newTab
  expect(destination.url()).toBe('about:blank')
  await expect(dialog).toHaveAttribute('data-phase', 'rotating')
  await dialog.locator('[data-platform="spotify"]').evaluate(link => {
    for (let i = 0; i < 3; i++) (link as HTMLAnchorElement).click()
  })
  await expect(destination).toHaveURL(spotify966)
  expect(Date.now() - elapsed).toBeGreaterThanOrEqual(750)
  expect(context.pages()).toHaveLength(2)
  await expect(dialog.locator('.ml-label')).toHaveCSS('rotate', '-180deg')
  await expect(spotify).toHaveCSS('rotate', '180deg')
  const selected = (await spotify.boundingBox())!
  expect(selected.x + selected.width / 2).toBeCloseTo(expanded.x + expanded.width / 2, 0)
  expect(selected.y + selected.height / 2).toBeCloseTo(expanded.y + expanded.height * .17, 0)
  await destination.close()
  await page.screenshot({ path: info.outputPath('vinyl-rotated.png') })
  const closing = await sampleArtwork()
  await dialog.getByRole('button', { name: 'Close platform selection' }).click()
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
  expect(await row.boundingBox()).toEqual(rowBounds)
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('')
  expect(await original!.evaluate(node => node.parentElement?.className)).toBe('ml-sleeve')
  expect((await disc.boundingBox())!.width).toBeCloseTo(width, 1)
  await expectArtworkDuringFlight(closing)
  await expect(disc.locator('.ml-label')).toHaveCSS('rotate', 'none')
  await expect.poll(() => disc.evaluate(node => node.getBoundingClientRect().right -
    node.parentElement!.getBoundingClientRect().right)).toBeCloseTo(width * (0.175 / 0.925), 0)
  expect(errors).toEqual([])
})

test('supports keyboard focus cycling, Escape, backdrop dismissal, and a second artwork', async ({ page }) => {
  await page.goto(route)
  const play = page.getByRole('article', { name: 'S.A.U.D.I' }).getByRole('button', { name: 'Play', exact: true })
  await play.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'S.A.U.D.I' })
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await expect(dialog.locator('.ml-record > img')).toHaveAttribute('src', '/music-list/152d0.svg')
  const close = dialog.getByRole('button', { name: 'Close platform selection' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('link', { name: 'YouTube' })).toBeFocused()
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
  const play = page.getByRole('article', { name: 'AFA' }).getByRole('button', { name: 'Play', exact: true })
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

test('opens from the exposed vinyl with pointer or touch and restores its focus', async ({ page, isMobile }) => {
  await page.goto(route)
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  const vinyl = row.getByRole('button', { name: 'Play vinyl for 966' })
  await vinyl.scrollIntoViewIfNeeded()
  const disc = (await vinyl.boundingBox())!
  const cover = (await row.locator('.ml-cover').boundingBox())!
  const x = (cover.x + cover.width + disc.x + disc.width) / 2
  const y = disc.y + disc.height / 2
  expect(x).toBeGreaterThan(cover.x + cover.width)
  if (isMobile) await page.touchscreen.tap(x, y)
  else await page.mouse.click(x, y)
  const dialog = page.getByRole('dialog', { name: '966' })
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await expect(dialog.locator('.ml-label img')).toHaveAttribute('src', '/music-list/b230d.png')
  await expect(dialog.getByRole('link')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(vinyl).toBeFocused()
  await page.keyboard.press('Space')
  await expect(dialog).toHaveAttribute('data-phase', 'open')
})

test('supports blocked tabs and reduced-motion keyboard platform selection', async ({ page, context }) => {
  await context.route(spotify966, route => route.fulfill({ body: 'Verified destination' }))
  await page.addInitScript(() => { window.open = () => null })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(route)
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  await row.getByRole('button', { name: 'Play', exact: true }).press('Enter')
  const dialog = page.getByRole('dialog', { name: '966' })
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  await dialog.getByRole('link', { name: 'Spotify' }).press('Enter')
  const fallback = dialog.getByRole('link', { name: 'Continue to Spotify in this tab' })
  await expect(fallback).toBeVisible({ timeout: 500 })
  await expect(dialog.locator('.ml-label')).toHaveCSS('rotate', '-180deg')
  await expect(fallback).toHaveAttribute('href', spotify966)
  await fallback.press('Enter')
  await expect(page).toHaveURL(spotify966)
})

test('cancels reserved navigation when the rotating popup is dismissed', async ({ page, context }) => {
  await context.route(spotify966, route => route.fulfill({ body: 'Verified destination' }))
  await page.goto(route)
  const row = page.getByRole('article', { name: '966', exact: true }).first()
  const play = row.getByRole('button', { name: 'Play', exact: true })
  await play.press('Enter')
  const dialog = page.getByRole('dialog', { name: '966' })
  await expect(dialog).toHaveAttribute('data-phase', 'open')
  const reserved = context.waitForEvent('page')
  await dialog.getByRole('link', { name: 'Spotify' }).press('Enter')
  const tab = await reserved
  await expect(dialog).toHaveAttribute('data-phase', 'rotating')
  await page.keyboard.press('Escape')
  await expect.poll(() => tab.isClosed()).toBe(true)
  await expect(dialog).toBeHidden()
  await expect(play).toBeFocused()
  await expect(row.locator('.ml-label')).toHaveCSS('rotate', 'none')
})
