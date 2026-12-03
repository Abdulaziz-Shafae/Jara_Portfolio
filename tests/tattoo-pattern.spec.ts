import { expect, test } from '@playwright/test'

test('opens from the index and zooms the repeating tile around the viewport center', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: /Infinite Tattoo Pattern/ }).click()
  await expect(page).toHaveURL(/\/poc\/tattoo-pattern$/)

  const surface = page.locator('.tattoo-pattern__surface')
  const slider = page.getByRole('slider', { name: 'Zoom' })
  const controls = page.getByRole('region', { name: 'Pattern controls' })

  await expect(surface).toHaveCSS('background-size', '1254px 1254px')
  await expect(surface).toHaveCSS('background-repeat', 'repeat')
  await expect(surface).toHaveCSS('background-position', '50% 50%')
  const viewport = await page.evaluate(() => ({ x: 0, y: 0, width: innerWidth, height: innerHeight }))
  expect(await surface.boundingBox()).toEqual(viewport)
  await expect(controls).toBeInViewport({ ratio: 1 })

  await slider.fill('10')
  await expect(page.getByRole('button', { name: 'Zoom Out' })).toBeDisabled()
  await expect(surface).toHaveCSS('background-size', '125.4px 125.4px')
  await slider.fill('300')
  await expect(page.getByRole('button', { name: 'Zoom In' })).toBeDisabled()
  await expect(surface).toHaveCSS('background-size', '3762px 3762px')
  await page.getByRole('button', { name: 'Zoom Out' }).click()
  await expect(page.getByRole('status')).toHaveText('290%')
  await page.getByRole('button', { name: 'Zoom In' }).click()
  await expect(page.getByRole('status')).toHaveText('300%')
  await page.getByRole('button', { name: 'Reset' }).click()
  await expect(surface).toHaveCSS('background-size', '1254px 1254px')

  await page.getByRole('button', { name: 'Hide controls' }).click()
  await expect(controls).toBeHidden()
  expect(await surface.boundingBox()).toEqual(viewport)
  await page.mouse.click(viewport.width / 2, viewport.height / 2)
  await expect(slider).toBeFocused()
})
