import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/poc/press-magazine')
  await page.locator('.press-region').evaluate(region => window.scrollTo(0, (region as HTMLElement).offsetTop))
  await expect(page.getByRole('heading', { name: 'JARA IN THE PRESS', exact: true })).toBeInViewport()
})

test('narrow navigation translates one connected spread and curls only at sheet boundaries', async ({ page, isMobile }) => {
  if (!isMobile) return
  await page.setViewportSize({ width: 390, height: 740 })
  await page.locator('.press-region').evaluate(region => scrollTo(0, region.getBoundingClientRect().top + scrollY))
  const stage = page.locator('.press-stage')
  const controls = page.getByRole('navigation', { name: 'Magazine navigation' })
  const spine = () => stage.evaluate(el => parseFloat(el.style.getPropertyValue('--press-spine')))
  const advance = async (name: 'Next page' | 'Previous page') => {
    await controls.getByRole('button', { name }).click()
    await expect(stage).toHaveAttribute('data-moving', 'true')
    await expect(stage).toHaveAttribute('data-moving', 'false')
  }
  const start = await spine()
  await advance('Next page')
  const contents = await spine()
  expect(contents).toBeGreaterThan(start + 200)
  await advance('Next page')
  const pageThree = await spine()
  expect(pageThree).toBeLessThan(contents - 200)
  await expect(controls.locator('output')).toHaveText('03 / 16')
  await advance('Next page')
  expect(await spine()).toBeGreaterThan(pageThree + 200)
  await advance('Previous page')
  expect(await spine()).toBeCloseTo(pageThree, 0)
  expect(await stage.evaluate(el => getComputedStyle(el).transform)).toBe('none')
})

test('cover shadow caster stays outside the canvas while opening and closing on a high-density phone', async ({ page, browser, isMobile }) => {
  if (!isMobile) return
  const context = await browser.newContext({ viewport: { width: 390, height: 740 },
    deviceScaleFactor: 3, isMobile: true, hasTouch: true })
  try {
    const phone = await context.newPage()
    await phone.goto(page.url())
    await phone.locator('.press-region').evaluate(region => scrollTo(0, region.getBoundingClientRect().top + scrollY))
    const stage = phone.locator('.press-stage')
    const controls = phone.getByRole('navigation', { name: 'Magazine navigation' })
    const pixel = () => stage.locator('canvas').evaluate(canvas => {
      const stage = canvas.parentElement!.getBoundingClientRect()
      const bounds = canvas.getBoundingClientRect()
      const x = Math.round((stage.left + 20 - bounds.left) * canvas.width / bounds.width)
      const y = Math.round((stage.top + stage.height / 2 - bounds.top) * canvas.height / bounds.height)
      return [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data]
    })
    const dragHalfway = async (backward: boolean) => {
      const edge = phone.getByRole('button', { name: backward ? 'Turn backward' : 'Open magazine' })
      const box = (await edge.boundingBox())!
      const x = box.x + box.width / 2
      const y = box.y + box.height * .8
      await phone.mouse.move(x, y)
      await phone.mouse.down()
      await phone.mouse.move(x + (backward ? 177 : -177), y, { steps: 12 })
      await expect(stage).toHaveAttribute('data-moving', 'true')
      await expect.poll(() => stage.evaluate(el => parseFloat(el.style.getPropertyValue('--press-spine'))))
        .toBeGreaterThan(140)
      expect((await pixel())[3]).toBe(0)
      await phone.mouse.up()
      await expect(stage).toHaveAttribute('data-moving', 'false')
    }
    await dragHalfway(false)
    if (await controls.locator('output').textContent() !== '02 / 16') {
      await controls.getByRole('button', { name: 'Table of Contents' }).click()
      await expect(controls.locator('output')).toHaveText('02 / 16')
      await expect(stage).toHaveAttribute('data-moving', 'false')
    }
    await dragHalfway(true)
    if (await controls.locator('output').textContent() !== 'Cover / 16') {
      await controls.getByRole('button', { name: 'Front cover' }).click()
      await expect(controls.locator('output')).toHaveText('Cover / 16')
      await expect(stage).toHaveAttribute('data-moving', 'false')
    }
    await dragHalfway(false)
  } finally { await context.close() }
})

test('switches at 900 CSS pixels and preserves the leaf through a round trip', async ({ page }) => {
  const stage = page.locator('.press-stage')
  const nav = page.getByRole('navigation', { name: 'Magazine navigation' })
  for (const width of [320, 375, 390, 430, 768, 899, 900, 901, 1024, 1440]) {
    await page.setViewportSize({ width, height: 740 })
    await expect(stage).toHaveAttribute('data-layout', width < 900 ? 'single' : 'spread')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.setViewportSize({ width: 390, height: 740 })
  await expect(stage).toHaveAttribute('data-layout', 'single')
  await page.locator('.press-region').evaluate(region => scrollTo(0, region.getBoundingClientRect().top + scrollY))
  await nav.getByRole('button', { name: 'Table of Contents' }).click()
  await expect(nav.locator('output')).toHaveText('02 / 16')
  await expect(stage).toHaveAttribute('data-moving', 'false')
  await nav.getByRole('button', { name: 'Next page' }).click()
  await expect(nav.locator('output')).toHaveText('03 / 16')
  await expect(stage).toHaveAttribute('data-moving', 'false')
  await page.setViewportSize({ width: 1024, height: 740 })
  await expect(nav.locator('output')).toHaveText('02–03 / 16')
  await page.setViewportSize({ width: 768, height: 430 })
  await expect(nav.locator('output')).toHaveText('03 / 16')
  await nav.getByRole('button', { name: 'Next page' }).click()
  await expect(stage).toHaveAttribute('data-moving', 'true')
  await page.setViewportSize({ width: 901, height: 740 })
  await expect(stage).toHaveAttribute('data-moving', 'false')
  await expect(nav.locator('output')).toHaveText(/^(02–03|04–05) \/ 16$/)
})

test('opens the original artwork, navigates contents and preserves state when opening an article', async ({ page, context, isMobile }) => {
  const counter = page.locator('.press-controls output')
  await expect(counter).toHaveText('Cover / 16')
  await page.getByRole('button', { name: 'Open magazine' }).click()
  await expect(page.locator('.press-stage')).toHaveAttribute('data-moving', 'false')
  await expect(counter).toHaveText(isMobile ? '02 / 16' : '02–03 / 16')
  await expect(page.getByRole('link', { name: '← Back to Lab' })).toBeInViewport()
  await page.getByRole('button', { name: 'Mille Arabia, page 4' }).click()
  const article = page.getByRole('link', { name: /Read article on Mille Arabia/ })
  await expect(article).toBeVisible()
  await expect(counter).toHaveText(isMobile ? '04 / 16' : '04–05 / 16')
  await context.route('https://www.milleworld.com/**', route => route.fulfill({ body: 'Publisher' }))
  const [popup] = await Promise.all([page.waitForEvent('popup'), article.click()])
  await expect(popup).toHaveURL('https://www.milleworld.com/saudi-rappers-you-need-to-be-listening-to/')
  await expect(counter).toHaveText(isMobile ? '04 / 16' : '04–05 / 16')
  await popup.close()
  await page.getByRole('button', { name: 'Back cover', exact: true }).click()
  await expect(page.locator('.press-stage')).toHaveAttribute('data-moving', 'false')
  await expect(counter).toHaveText('Back / 16')
  await page.getByRole('link', { name: 'Skip Magazine' }).click()
  await expect(page.locator('#after-magazine')).toBeFocused()
  await expect(page.locator('#after-magazine')).toBeInViewport()
})

test('the Table of Contents shortcut turns to the contents and synchronizes scroll', async ({ page, isMobile }) => {
  if (isMobile) {
    await page.setViewportSize({ width: 320, height: 664 })
    await page.locator('.press-region').evaluate(region => window.scrollTo(0, (region as HTMLElement).offsetTop))
  }
  const controls = page.getByRole('navigation', { name: 'Magazine navigation' })
  const shortcut = controls.getByRole('button', { name: 'Table of Contents' })
  const stage = page.locator('.press-stage')
  await expect(controls.getByRole('button').nth(1)).toHaveAccessibleName('Table of Contents')
  await expect(shortcut).toHaveAttribute('title', 'Table of Contents')
  const row = (await controls.boundingBox())!
  const viewport = page.viewportSize()!
  expect(Math.abs(row.x + row.width / 2 - viewport.width / 2)).toBeLessThan(1)
  expect(row.width).toBeLessThanOrEqual(viewport.width)

  async function openContents() {
    await expect(shortcut).toBeEnabled()
    await shortcut.click()
    await expect(stage).toHaveAttribute('data-moving', 'true')
    await expect(stage).toHaveAttribute('data-moving', 'false')
    await expect(controls.locator('output')).toHaveText(isMobile ? '02 / 16' : '02–03 / 16')
    await expect(page.getByRole('navigation', { name: 'Contents', exact: true })
      .getByRole('button', { name: 'Arab News, page 3' })).toBeVisible()
    await expect(shortcut).toBeDisabled()
    await expect.poll(() => page.locator('.press-region').evaluate(region => scrollY - (region as HTMLElement).offsetTop))
      .toBeCloseTo(isMobile ? 245 : 320, 0)
  }

  await openContents()
  await controls.getByRole('button', { name: 'Next page' }).click()
  await expect(controls.locator('output')).toHaveText(isMobile ? '03 / 16' : '04–05 / 16')
  await expect(stage).toHaveAttribute('data-moving', 'false')
  await openContents()
})

test('supports reduced motion, scoped keyboard navigation and saved settings', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.press-region')).toHaveAttribute('data-reduced', 'true')
  const counter = page.locator('.press-controls output')
  const next = page.getByRole('button', { name: 'Next page', exact: true })
  await next.focus()
  await page.keyboard.press('ArrowRight')
  await expect(counter).toHaveText(isMobile ? '02 / 16' : '02–03 / 16')
  await page.keyboard.press('End')
  await expect(counter).toHaveText('Back / 16')
  await page.getByRole('button', { name: 'Show physics settings' }).click()
  const sensitivity = page.getByRole('slider', { name: 'Scroll sensitivity' })
  await sensitivity.focus()
  await page.keyboard.press('End')
  await expect(sensitivity).toHaveValue('2')
  await page.getByRole('textbox', { name: 'Preset name' }).fill('Test preset')
  await page.getByRole('button', { name: 'Save preset' }).click()
  await page.getByRole('button', { name: 'Reset to Defaults' }).click()
  await expect(sensitivity).toHaveValue('1')
  await page.getByRole('button', { name: 'Apply', exact: true }).click()
  await expect(sensitivity).toHaveValue('2')
  await page.reload()
  await page.getByRole('button', { name: 'Show physics settings' }).click()
  await expect(page.getByRole('slider', { name: 'Scroll sensitivity' })).toHaveValue('2')
})

test('settles fractional scroll in both directions and supports reverse navigation', async ({ page, isMobile }) => {
  const stage = page.locator('.press-stage')
  const counter = page.locator('.press-controls output')
  const step = isMobile ? 245 : 320
  async function scroll(amount: number) {
    await page.evaluate(y => window.scrollBy(0, y), amount)
    await expect(stage).toHaveAttribute('data-moving', 'true')
    await expect(stage).toHaveAttribute('data-moving', 'false')
  }
  await scroll(Math.round(step * .19))
  await expect(counter).toHaveText('Cover / 16')
  await scroll(Math.round(step * .73))
  await expect(counter).toHaveText(isMobile ? '02 / 16' : '02–03 / 16')
  await scroll(Math.round(-step * .73))
  await expect(counter).toHaveText('Cover / 16')
})

test('keeps a grabbed sheet under the pointer and completes the drag', async ({ page, isMobile }) => {
  const cover = page.getByRole('button', { name: 'Open magazine' })
  const bounds = (await cover.boundingBox())!
  const x = bounds.x + bounds.width * .91
  const y = bounds.y + bounds.height * .64
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let step = 1; step <= 10; step++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - bounds.width * step * .078, y }] })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - bounds.width * .78, y, { steps: 12 })
    await expect(page.locator('.press-stage')).toHaveAttribute('data-moving', 'true')
    await page.mouse.up()
  }
  await expect(page.locator('.press-controls output')).toHaveText(isMobile ? '02 / 16' : '02–03 / 16')
  await expect(page.locator('.press-stage')).toHaveAttribute('data-moving', 'false')
})

test('draws the turning sheet over the interface and ends on one closed cover', async ({ page, isMobile }) => {
  if (!isMobile) {
    await page.setViewportSize({ width: 1120, height: 630 })
    await page.locator('.press-region').evaluate(region => window.scrollTo(0, (region as HTMLElement).offsetTop))
  }
  const stage = page.locator('.press-stage')
  const next = page.getByRole('button', { name: 'Next page', exact: true })
  const backCover = page.getByRole('button', { name: 'Back cover', exact: true })
  await next.click()
  await expect(stage).toHaveAttribute('data-state', 'open')
  await expect(stage).toHaveAttribute('data-moving', 'false')
  // Page 02 → 03 only translates the open spread on narrow screens.
  // Page 03 → 04 is the first interior sheet curl.
  if (isMobile) {
    await next.click()
    await expect(stage).toHaveAttribute('data-moving', 'true')
    await expect(stage).toHaveAttribute('data-moving', 'false')
  }

  const paper = (await page.locator('.press-slot-0').boundingBox())!
  const edge = (await page.getByRole('button', { name: 'Turn forward', exact: true }).boundingBox())!
  const x = edge.x + edge.width * .95
  const y = edge.y + edge.height * .42
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - paper.width * .42, y, { steps: 12 })
  await expect(stage).toHaveAttribute('data-moving', 'true')
  await expect(stage).toHaveCSS('z-index', '2')
  await expect.poll(() => stage.locator('canvas').evaluate(canvas => {
    const bounds = canvas.getBoundingClientRect()
    const frame = canvas.parentElement!.getBoundingClientRect()
    const scale = canvas.height / bounds.height
    const pixels = canvas.getContext('2d')!
    const opaque = (y: number) => pixels.getImageData(0, Math.round((y - bounds.top) * scale), canvas.width, 1)
      .data.some((value, i) => i % 4 === 3 && value > 240)
    return [opaque(frame.top - 1), opaque(frame.bottom + 1)]
  })).toEqual([true, true])
  await expect(next).toHaveJSProperty('disabled', false)
  await expect(stage.locator('canvas')).toHaveCSS('pointer-events', 'none')
  await page.mouse.up()

  await backCover.click()
  await expect(stage).toHaveAttribute('data-state', 'back')
  await expect(stage).toHaveAttribute('data-moving', 'false')
  await expect(backCover).toBeDisabled()
  await expect(next).toBeDisabled()
  await expect(stage.locator('article')).toHaveCount(1)
  await expect(stage.getByRole('link', { name: /Read article on Jamalouki/ })).toBeVisible()
  const edgePixels = await stage.locator('canvas').evaluate(canvas => {
    const bounds = canvas.getBoundingClientRect()
    const cover = canvas.parentElement!.querySelector('article')!.getBoundingClientRect()
    const x = (coordinate: number) => Math.round((coordinate - bounds.left) * canvas.width / bounds.width)
    const y = Math.round((cover.top + cover.height / 2 - bounds.top) * canvas.height / bounds.height)
    const context = canvas.getContext('2d')!
    return [cover.left - 1.5, cover.right + 1.5].map(edge => context.getImageData(x(edge), y, 1, 1).data[3])
  })
  expect(Math.max(...edgePixels)).toBeLessThan(128)
  await page.evaluate(() => window.scrollBy(0, innerHeight))
  await expect(page.locator('#after-magazine')).toBeInViewport({ ratio: .95 })
  await expect(stage).not.toBeInViewport()
})

test('contents rows show an ink accent on hover, press and keyboard focus', async ({ page, isMobile }) => {
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  const row = page.getByRole('button', { name: 'Mille Arabia, page 4' })
  await expect(row).toBeVisible()
  await expect(row).toHaveCSS('user-select', 'none')
  const rows = page.getByRole('navigation', { name: 'Contents' }).getByRole('button')
  await expect(rows).toHaveCount(10)
  const layout = await rows.evaluateAll(buttons => {
    const page = buttons[0].closest('article')!.getBoundingClientRect()
    return buttons.map(button => {
      const row = button.getBoundingClientRect()
      return [
        Math.round((row.left - page.left) / page.width * 440),
        Math.round((row.top - page.top) / page.height * 590),
        Math.round(row.width / page.width * 440),
        Math.round(row.height / page.height * 590),
      ]
    })
  })
  expect(layout).toEqual(Array.from({ length: 10 }, (_, i) => [25, 184 + i * 27, 390, 27]))

  if (isMobile) {
    const bounds = (await row.boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }],
    })
    await expect(row).toHaveAttribute('data-pressed', '')
    await expect(row).toHaveCSS('background-color', 'rgba(101, 27, 50, 0.23)')
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(row).not.toHaveAttribute('data-pressed', '')
    await cdp.detach()
  } else {
    for (const item of await rows.all()) {
      await item.hover()
      await expect(item).toHaveCSS('background-color', 'rgba(101, 27, 50, 0.16)')
      expect(await item.evaluate(button => getComputedStyle(button, '::before').opacity)).toBe('1')
    }
    await row.hover()
    await page.mouse.down()
    await expect(row).toHaveCSS('background-color', 'rgba(101, 27, 50, 0.23)')
    await page.mouse.move(0, 0)
    await page.mouse.up()
  }

  await page.keyboard.press('Tab')
  await row.focus()
  await expect(row).toBeFocused()
  await expect(row).toHaveCSS('outline-color', 'rgb(101, 27, 50)')
  await expect(row).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: /Read article on Mille Arabia/ })).toBeVisible()
})
