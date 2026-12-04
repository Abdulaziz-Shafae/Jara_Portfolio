import { expect, test } from '@playwright/test'

const pocs = [
  ['vinyl-player', '.deck'],
  ['tattoo-glow', '.glow-controls'],
  ['music-list-vinyl', '.ml-hero'],
  ['tattoo-pattern', '.tattoo-pattern__controls'],
]

for (const [slug, experiment] of pocs) {
  test(`returns directly to the Lab from ${slug}`, async ({ page, context, isMobile, baseURL }) => {
    await page.goto('/poc/' + slug)

    const back = page.getByRole('link', { name: '← Back to Lab', exact: true })
    await expect(back).toHaveCount(1)
    await expect(back).toHaveAttribute('href', '/')
    await expect(back).toBeInViewport({ ratio: 1 })
    const linkBounds = (await back.boundingBox())!
    const experimentBounds = (await page.locator(experiment).boundingBox())!
    expect(linkBounds.height).toBeGreaterThanOrEqual(44)
    expect(linkBounds.x).toBeLessThan(60)
    expect(linkBounds.y).toBeLessThan(24)
    expect(linkBounds.y + linkBounds.height).toBeLessThanOrEqual(experimentBounds.y)

    if (isMobile) {
      await back.tap()
    } else {
      await back.hover()
      await expect(back).toHaveCSS('border-color', 'rgb(229, 35, 54)')
      await page.keyboard.press('Tab')
      await expect(back).toBeFocused()
      await page.keyboard.press('Enter')
    }

    await expect(page).toHaveURL(new URL('/', baseURL).href)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Interactive Lab.')
    await expect(back).toHaveCount(0)
    expect(context.pages()).toEqual([page])
  })
}

test('restores Lab navigation along with the pattern controls', async ({ page }) => {
  await page.goto('/poc/tattoo-pattern')
  const hide = page.getByRole('button', { name: 'Hide controls' })
  const back = page.getByRole('link', { name: '← Back to Lab' })
  const slider = page.getByRole('slider', { name: 'Zoom' })

  await hide.click()
  await expect(back).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(slider).toBeFocused()
  await expect(back).toBeVisible()

  await hide.click()
  await expect(back).toHaveCount(0)
  await page.locator('.tattoo-pattern__surface').click()
  await expect(slider).toBeFocused()
  await expect(back).toBeVisible()
})
