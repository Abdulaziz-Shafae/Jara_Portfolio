import { expect, test } from '@playwright/test'

test('renders the original Fashion assets and lights only the local tattoo pattern', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await page.getByRole('link', { name: 'Interactive Tattoo Glow' }).click()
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
    await expect.poll(() => glow.evaluate(element => parseFloat((element as HTMLElement).style.getPropertyValue('--glow-x')))).toBeCloseTo(point.x, 0)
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
  const productAfter = await product.screenshot()
  expect(productAfter.equals(productBefore)).toBe(true)
  const difference = await page.evaluate(async ({ before, after, center }) => {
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
    let outside = 0
    for (let y = 65; y < Math.min(a.height, center.y + 95); y++) {
      for (let x = 0; x < a.width; x++) {
        const index = (y * a.width + x) * 4
        const delta = Math.max(...[0, 1, 2].map(channel => Math.abs(a.data[index + channel] - b.data[index + channel])))
        const distance = Math.hypot(x - center.x, y - center.y)
        if (distance < 80 && delta > 10) lit++
        if (distance < 80 && delta === 0) dark++
        if (distance > 134 && delta > 2) outside++
      }
    }
    return { lit, dark, outside }
  }, { before: idle.toString('base64'), after: lit.toString('base64'), center: touch })
  expect(difference.lit).toBeGreaterThan(30)
  expect(difference.dark).toBeGreaterThan(100)
  expect(difference.outside).toBe(0)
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
