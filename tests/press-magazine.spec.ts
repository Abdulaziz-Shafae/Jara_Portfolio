import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/poc/press-magazine')
  await page.locator('.press-region').evaluate(region => window.scrollTo(0, (region as HTMLElement).offsetTop))
  await expect(page.getByRole('heading', { name: 'JARA IN THE PRESS', exact: true })).toBeInViewport()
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
