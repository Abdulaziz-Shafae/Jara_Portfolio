import { expect, test } from '@playwright/test'

test('isolated DJ deck responds to controls and mini player', async ({ page }) => {
  await page.goto('/poc/dj-vinyl-player')
  await expect(page.getByRole('heading', { name: 'MUSIC', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Record collection' }).getByRole('button')).toHaveCount(6)
  await expect(page.locator('.dj-deck img[src$="f9716.png"]')).toHaveCount(0)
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

test('track bar starts paused playback and scrubs while playing', async ({ page, hasTouch }) => {
  await page.goto('/poc/dj-vinyl-player')
  await expect(page.locator('.dj-timing')).toContainText('2:30')
  const seek = page.getByRole('slider', { name: 'Seek track' })
  await seek.scrollIntoViewIfNeeded()
  const box = (await seek.boundingBox())!
  const y = box.y + box.height / 2
  const x = (fraction: number) => box.x + box.width * fraction
  const transport = page.locator('.dj-transport')
  await expect(transport.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  if (hasTouch) await page.touchscreen.tap(x(.3), y)
  else await page.mouse.click(x(.3), y)
  await expect(transport.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  const progress = () => seek.evaluate(element => (element as HTMLInputElement).valueAsNumber)
  await expect.poll(progress).toBeGreaterThan(.26)
  await expect.poll(progress).toBeLessThan(.39)
  if (hasTouch) {
    const cdp = await page.context().newCDPSession(page)
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x(.32), y }] })
      for (const fraction of [.42, .52, .62, .72]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x(fraction), y }] })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } finally { await cdp.detach() }
  } else {
    await page.mouse.move(x(.32), y)
    await page.mouse.down()
    await page.mouse.move(x(.72), y, { steps: 8 })
    await page.mouse.up()
  }
  await expect.poll(progress).toBeGreaterThan(.66)
  await expect.poll(progress).toBeLessThan(.8)
  await expect(transport.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
})

test('all crate transfers land and titles remain within the screen', async ({ page }) => {
  test.setTimeout(45000)
  await page.goto('/poc/dj-vinyl-player')
  const slots = page.getByRole('region', { name: 'Record collection' }).getByRole('button')
  const deckCover = page.locator('.dj-disc .dj-label img')
  const screen = page.locator('.dj-screen')
  const title = screen.locator('strong')
  const covers = ['48c49.png', 'c743a.png', 'fc866.png', '61f0f.png', 'c183f.png', 'f2ee7.png']
  for (const index of [0, 1, 2, 3, 4, 5]) {
    await slots.nth(index).click()
    if (index === 0) {
      await expect(page.locator('.dj-flight')).toHaveCount(1)
      await slots.nth(1).dispatchEvent('click')
    }
    await expect(deckCover).toHaveAttribute('src', '/music/' + covers[index])
    await expect(page.locator('.dj-flight')).toHaveCount(0)
    await expect(slots.nth(index)).toHaveAttribute('data-empty', 'true')
    const fits = await screen.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return [...element.querySelectorAll('.dj-title-window,.dj-track-progress,.dj-timing')].every(child => {
        const rect = child.getBoundingClientRect()
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
          rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1
      })
    })
    expect(fits).toBe(true)
    const overflows = await title.evaluate(element => element.clientWidth > element.parentElement!.clientWidth + 1)
    await expect(title).toHaveAttribute('data-marquee', String(overflows))
  }
  await page.getByRole('button', { name: 'View' }).click()
  const lcd = page.locator('.dj-label-stationary')
  await expect(lcd).toHaveCSS('transform', 'none')
  expect(await lcd.evaluate(el => !!el.closest('.dj-disc'))).toBe(false)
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
