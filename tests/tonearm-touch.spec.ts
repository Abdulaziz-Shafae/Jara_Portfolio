import { expect, test } from '@playwright/test'

test('tonearm tap, hold and drag keep their feedback without browser highlighting', async ({ page, browserName, hasTouch }) => {
  test.setTimeout(60000)
  await page.goto('/poc/vinyl-player')
  const player = page.locator('.music')
  const arm = player.locator('.tonearm')
  const grip = arm.locator('.arm-art')
  const image = grip.locator('img')
  const deck = player.locator('.deck')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const cdp = hasTouch && browserName === 'chromium' ? await page.context().newCDPSession(page) : null
  await expect.poll(() => progress.evaluate((input: HTMLInputElement) => Number(input.max))).toBeGreaterThan(1)
  await deck.scrollIntoViewIfNeeded()
  const gripCenter = async () => {
    const box = (await grip.boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }

  for (const control of [arm, grip, image, deck.locator('.stop'), deck.getByRole('slider'), player.getByRole('button', { name: 'Play', exact: true })]) {
    // Windows WebKit builds may omit the iOS-only property. Chromium checks its computed value.
    const highlight = await control.evaluate(element => getComputedStyle(element).getPropertyValue('-webkit-tap-highlight-color').trim())
    if (browserName === 'chromium' || highlight) expect(highlight).toBe('rgba(0, 0, 0, 0)')
  }
  await expect(grip).toHaveCSS('user-select', 'none')
  for (const target of [player.locator('h1'), player.locator('.title p'), deck, player.locator('.panel'), player.locator('.crate')]) {
    await expect(target).toHaveCSS('user-select', 'none')
  }
  await expect(image).toHaveAttribute('draggable', 'false')
  const callout = await grip.evaluate(element => getComputedStyle(element).getPropertyValue('-webkit-touch-callout').trim())
  if (callout) expect(callout).toBe('none')

  const tap = await gripCenter()
  if (hasTouch) await page.touchscreen.tap(tap.x, tap.y)
  else await page.mouse.click(tap.x, tap.y)
  await expect(player).toHaveAttribute('data-mode', 'playing')

  const from = await gripCenter()
  const frame = (await deck.boundingBox())!
  const pivot = { x: 333.36 + 204.073 * .802, y: 6.91 + 332.397 * .164 }
  const x = (from.x - frame.x) * 664 / frame.width - pivot.x
  const y = (from.y - frame.y) * 451 / frame.height - pivot.y
  const angle = .13
  const to = {
    x: frame.x + (pivot.x + x * Math.cos(angle) - y * Math.sin(angle)) * frame.width / 664,
    y: frame.y + (pivot.y + x * Math.sin(angle) + y * Math.cos(angle)) * frame.height / 451,
  }
  await page.evaluate(() => {
    document.addEventListener('dragstart', () => { document.body.dataset.nativeDrag = 'true' })
  })
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
  else {
    // Playwright WebKit exposes touchscreen tap, so sustained presses and drags use its native pointer input.
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
  }
  await expect(arm).toHaveAttribute('data-held', 'true')
  await page.waitForTimeout(650)
  await expect(arm).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(arm).toHaveAttribute('data-held', 'true')
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('')

  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] })
  else await page.mouse.move(to.x, to.y, { steps: 5 })
  await expect(arm).toHaveAttribute('data-dragging', 'true')
  await expect(image).toHaveCSS('filter', /sepia\(0\.8\)/)
  await expect(player).toHaveAttribute('data-mode', 'paused')
  expect(Number(await progress.inputValue())).toBeGreaterThan(5)
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await page.mouse.up()
  await expect(arm).not.toHaveAttribute('data-held')
  await expect(arm).not.toHaveAttribute('data-dragging')
  await expect(player).toHaveAttribute('data-mode', 'playing')
  await expect(page.locator('body')).not.toHaveAttribute('data-native-drag')

  if (cdp) {
    for (const mode of ['paused', 'playing']) {
      const point = await gripCenter()
      await page.touchscreen.tap(point.x, point.y)
      await expect(player).toHaveAttribute('data-mode', mode)
    }
    // Start the cancellation probe in the middle of the playable arc.
    const length = await progress.evaluate((input: HTMLInputElement) => Number(input.max))
    await progress.fill(String(length * .5))
    await page.waitForTimeout(350)
    const point = await gripCenter()
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x - 7, y: point.y - 2 }] })
    await expect(arm).toHaveAttribute('data-dragging', 'true')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(arm).not.toHaveAttribute('data-held')
    await expect(arm).not.toHaveAttribute('data-dragging')
    await expect(player).toHaveAttribute('data-mode', 'paused')
    const resumed = await gripCenter()
    await page.touchscreen.tap(resumed.x, resumed.y)
    await expect(player).toHaveAttribute('data-mode', 'playing')
  }

  await deck.getByRole('slider', { name: 'Volume knob' }).focus()
  await page.keyboard.press('Tab')
  await expect(arm).toBeFocused()
  await expect(grip).toHaveCSS('outline-style', 'solid')

  if (hasTouch) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
    const leaks = await deck.evaluate(frame => {
      const r = frame.getBoundingClientRect()
      return [r.top - 2, r.bottom + 2].some(y =>
        [r.left + 8, r.left + r.width * .65, r.left + r.width * .89].some(x =>
          document.elementFromPoint(x, y)?.closest('.tonearm')))
    })
    expect(leaks).toBe(false)
    await page.screenshot({ path: test.info().outputPath('mobile-interaction.png'), fullPage: true })
    await page.evaluate(() => window.scrollTo(0, 0))
    if (cdp) {
      const title = (await player.locator('h1').boundingBox())!
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: title.x + 30, y: title.y + title.height / 2 }] })
      await page.waitForTimeout(650)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      expect(await page.evaluate(() => window.getSelection()?.isCollapsed)).toBe(true)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 28, y: 410 }] })
      for (const y of [380, 340, 290, 240, 190]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 28, y }] })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    } else {
      await page.mouse.move(28, 410)
      await page.mouse.wheel(0, 220)
    }
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(20)
  }
})
