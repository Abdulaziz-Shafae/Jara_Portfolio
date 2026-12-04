import { expect, test } from '@playwright/test'

test('renders the original Fashion assets and lights only the local tattoo pattern', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('link', { name: 'Tattoo Glow', exact: true }).click()
  const fashion = page.locator('.fashion')
  const glow = fashion.locator('.tattoo-glow')
  const tattoos = fashion.locator('.tattoo-base')
  const product = fashion.locator('.fashion-products img').first()
  const strokes = fashion.locator('.tattoo-strokes')
  await expect(page.getByRole('heading', { name: 'Fashion' })).toBeVisible()
  await fashion.locator('img').evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())))
  await page.evaluate(() => document.fonts.ready)
  await expect(fashion).toHaveCSS('background-color', 'rgb(10, 10, 10)')
  // The Figma PNG already carries its 10% opacity in the alpha channel.
  await expect(tattoos).toHaveCSS('opacity', '1')
  const alpha = await tattoos.evaluate(element => {
    const image = element as HTMLImageElement
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data
    let max = 0
    for (let index = 3; index < rgba.length; index += 4) max = Math.max(max, rgba[index])
    return max
  })
  expect(alpha).toBe(26)
  await expect(strokes).toHaveCSS('mask-image', /41c1a\.png/)
  await expect(glow).toHaveCSS('mask-image', /radial-gradient\((?:circle )?130px/)
  await expect(page.getByRole('button', { name: 'Silver White' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  if (!mobile) await page.mouse.move(4, 4)
  await expect(glow).toHaveCSS('opacity', '0')
  const idle = await page.screenshot({ path: 'test-results/tattoo-' + info.project.name + '-original.png', fullPage: true })
  const frame = (await fashion.boundingBox())!
  const point = { x: Math.round(frame.width * .29), y: mobile ? 83 : 135 }
  const touch = { x: frame.x + point.x, y: frame.y + point.y }
  const cdp = mobile ? await page.context().newCDPSession(page) : null
  async function activate() {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] })
    else await page.mouse.move(touch.x, touch.y, { steps: 18 })
    await expect(glow).toHaveAttribute('data-active', 'true')
    await expect(glow).toHaveCSS('opacity', '0.85')
    await expect.poll(() => glow.evaluate((element, target) => {
      const style = (element as HTMLElement).style
      return Math.hypot(
        parseFloat(style.getPropertyValue('--glow-x')) - target.x,
        parseFloat(style.getPropertyValue('--glow-y')) - target.y,
      )
    }, point)).toBeLessThan(0.5)
  }
  async function deactivate() {
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.move(4, 4)
    await expect(glow).toHaveAttribute('data-active', 'false')
    await expect(glow).toHaveCSS('transition-duration', '0.4s')
    await expect(glow).toHaveCSS('opacity', '0')
  }
  const productBefore = await product.screenshot()
  await activate()
  const lit = await page.screenshot({ fullPage: true })
  const foreground = await fashion.locator('.section-label, .fashion-heading, .fashion-products').evaluateAll(elements =>
    elements.map(element => {
      const { top, bottom } = element.getBoundingClientRect()
      return { top: top + scrollY, bottom: bottom + scrollY }
    }))
  const productAfter = await product.screenshot()
  expect(productAfter.equals(productBefore)).toBe(true)
  const difference = await page.evaluate(async ({ before, after, center, foreground }) => {
    async function pixels(base64: string) {
      const image = new Image()
      image.src = 'data:image/png;base64,' + base64
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, image.width, image.height)
    }
    const a = await pixels(before)
    const b = await pixels(after)
    let lit = 0
    let dark = 0
    const outside: [number, number, number][] = []
    for (let y = 65; y < Math.min(a.height, center.y + 95); y++) {
      // Isolate tattoo pixels from text antialiasing and image compositing.
      if (foreground.some(({ top, bottom }) => y >= top && y < bottom)) continue
      for (let x = 0; x < a.width; x++) {
        const index = (y * a.width + x) * 4
        const delta = Math.max(...[0, 1, 2].map(channel => Math.abs(a.data[index + channel] - b.data[index + channel])))
        const distance = Math.hypot(x - center.x, y - center.y)
        if (distance < 80 && delta > 10) lit++
        if (distance < 80 && delta === 0) dark++
        if (distance > 134 && delta > 2 && outside.length < 10) outside.push([x, y, delta])
      }
    }
    return { lit, dark, outside }
  }, { before: idle.toString('base64'), after: lit.toString('base64'), center: touch, foreground })
  expect(difference.lit).toBeGreaterThan(30)
  expect(difference.dark).toBeGreaterThan(100)
  expect(difference.outside).toEqual([])
  if (!mobile) {
    await page.mouse.move(touch.x + 150, touch.y + 30, { steps: 30 })
    await expect.poll(() => glow.evaluate(element => parseFloat((element as HTMLElement).style.getPropertyValue('--glow-x')))).toBeCloseTo(point.x + 150, 0)
  }
  await deactivate()

  for (const [name, rgb] of [['JARA Red', '229, 35, 54'], ['Electric Blue', '51, 102, 255'], ['Silver White', '238, 238, 238']]) {
    const swatch = page.getByRole('button', { name })
    await swatch.click()
    await expect(swatch).toHaveAttribute('aria-pressed', 'true')
    await activate()
    await expect(strokes).toHaveCSS('background-color', 'rgb(' + rgb + ')')
    await expect(tattoos).toHaveCSS('opacity', '1')
    if (name === 'Electric Blue') {
      await page.screenshot({ path: 'test-results/tattoo-' + info.project.name + '-glow.png', fullPage: true })
    }
    await deactivate()
  }
  expect(errors).toEqual([])
})

test('glow settings apply immediately, persist, validate and copy JSON', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/poc/tattoo-glow')
  const gear = page.getByRole('button', { name: 'Glow settings' })
  const panel = page.getByRole('region', { name: 'Glow settings' })
  const layer = page.locator('.tattoo-background')
  const custom = page.getByLabel('Custom color')
  const hex = page.getByRole('textbox', { name: 'HEX' })
  const slider = (name: string) => page.getByRole('slider', { name })
  const toggle = () => info.project.name === 'desktop' ? gear.press('Enter') : gear.tap()
  await expect(gear).toHaveAttribute('aria-expanded', 'false')
  await toggle()
  await expect(panel).toBeVisible()
  await slider('Glow radius').fill('220')
  await expect(page.locator('.tattoo-glow')).toHaveCSS('mask-image', /220px/)
  await slider('Glow brightness').fill('64')
  await expect(layer).toHaveCSS('--glow-intensity', '0.64')
  await slider('Edge softness').fill('75')
  await expect(page.locator('.tattoo-glow')).toHaveCSS('mask-image', /17\.5%.*58\.5%/)
  await slider('Bloom intensity').fill('80')
  await expect(page.locator('.tattoo-diffusion')).toHaveCSS('filter', /8px/)
  await page.getByRole('button', { name: 'JARA Red' }).click()
  await expect(custom).toHaveValue('#e52336')
  await expect(hex).toHaveValue('#E52336')
  await slider('Hue').fill('120')
  await slider('Saturation').fill('100')
  await slider('Color brightness').fill('100')
  await expect(hex).toHaveValue('#00FF00')
  await custom.fill('#2bdf91')
  await expect(hex).toHaveValue('#2BDF91')
  await expect(page.getByRole('button', { name: 'JARA Red' })).toHaveAttribute('aria-pressed', 'false')
  await hex.fill('#oops')
  await expect(hex).toHaveAttribute('aria-invalid', 'true')
  await expect(layer).toHaveCSS('--glow-color', '#2BDF91')
  await hex.fill('#36f')
  await expect(page.getByRole('button', { name: 'Electric Blue' })).toHaveAttribute('aria-pressed', 'true')
  await hex.fill('#aa48ef')
  await expect(custom).toHaveValue('#aa48ef')
  await page.getByRole('button', { name: 'Copy Settings' }).click()
  await expect(panel.getByText('Settings copied.', { exact: true })).toBeVisible()
  expect(await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()))).toEqual({
    radius: 220, brightness: 64, softness: 75, bloom: 80, color: '#AA48EF',
  })
  await page.screenshot({ path: 'test-results/glow-settings-' + info.project.name + '.png', fullPage: true })
  await toggle()
  await expect(panel).toBeHidden()
  if (info.project.name === 'mobile') {
    const fashion = page.locator('.fashion')
    // Closing a focused panel can leave the touch viewport scrolled.
    await page.evaluate(() => window.scrollTo(0, 0))
    const frame = (await fashion.boundingBox())!
    const point = { x: frame.x + Math.round(frame.width * .29), y: frame.y + 83 }
    await expect.poll(() => fashion.evaluate((element, { x, y }) =>
      element.contains(document.elementFromPoint(x, y)), point)).toBe(true)
    const session = await context.newCDPSession(page)
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    try {
      await expect(page.locator('.tattoo-glow')).toHaveCSS('opacity', '0.64')
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await session.detach()
    }
  } else {
    await page.mouse.move(260, 170)
    await expect(page.locator('.tattoo-glow')).toHaveCSS('opacity', '0.64')
  }
  await expect(page.locator('.tattoo-strokes')).toHaveCSS('background-color', 'rgb(170, 72, 239)')
  await page.reload()
  await toggle()
  await expect(slider('Glow radius')).toHaveValue('220')
  await expect(slider('Glow brightness')).toHaveValue('64')
  await expect(slider('Edge softness')).toHaveValue('75')
  await expect(slider('Bloom intensity')).toHaveValue('80')
  await expect(hex).toHaveValue('#AA48EF')
  await page.getByRole('button', { name: 'Reset to Defaults' }).click()
  await expect(hex).toHaveValue('#EEEEEE')
  await expect(slider('Glow radius')).toHaveValue('130')
  await expect(slider('Glow brightness')).toHaveValue('85')
  await expect(slider('Edge softness')).toHaveValue('50')
  await expect(slider('Bloom intensity')).toHaveValue('30')

  await page.evaluate(() => localStorage.setItem('jara.tattoo-glow', JSON.stringify({ radius: 999, brightness: 12, softness: '45', color: 'invalid' })))
  await page.reload()
  await expect(layer).toHaveCSS('--glow-radius', '130px')
  await expect(layer).toHaveCSS('--glow-intensity', '0.12')
  await expect(layer).toHaveCSS('--glow-stop-inner', '35%')
  await expect(layer).toHaveCSS('--glow-color', '#EEEEEE')
  expect(errors).toEqual([])
})
