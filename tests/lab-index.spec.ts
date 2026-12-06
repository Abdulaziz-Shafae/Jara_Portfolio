import { expect, test } from '@playwright/test'

test('the lab index presents static previews and supports keyboard navigation', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page).toHaveTitle('JARA — Interactive Lab')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Interactive Lab.')
  await expect(page.locator('iframe')).toHaveCount(0)

  const links = page.getByRole('link')
  const experiments = [
    ['Vinyl Player', 'vinyl-player'],
    ['Tattoo Glow', 'tattoo-glow'],
    ['Vinyl Selector', 'music-list-vinyl'],
    ['Infinite Tattoo Pattern', 'tattoo-pattern'],
    ['Interactive Press Magazine', 'press-magazine'],
    ['Global Vinyl Player', 'global-vinyl-player'],
    ['Global DJ Vinyl Player', 'global-dj-vinyl-player'],
    ['DJ Vinyl Player', 'dj-vinyl-player'],
  ]
  await expect(links).toHaveCount(experiments.length)

  const first = (await links.nth(0).boundingBox())!
  const second = (await links.nth(1).boundingBox())!
  if (info.project.name === 'mobile') {
    expect(second.x).toBe(first.x)
    expect(second.y).toBeGreaterThan(first.y)
  } else {
    expect(second.x).toBeGreaterThan(first.x)
    expect(second.y).toBe(first.y)
  }

  for (const [index, [title, slug]] of experiments.entries()) {
    const link = links.nth(index)
    await expect(link).toHaveAccessibleName(title)
    await expect(link).toHaveAttribute('href', '/poc/' + slug)
    const preview = link.locator('img')
    await expect(preview).toHaveAttribute('src', '/lab/' + (slug === 'dj-vinyl-player' ? 'vinyl-player' : slug === 'global-dj-vinyl-player' ? 'global-vinyl-player' : slug) + '.webp')
    await preview.evaluate(image => image.decode())
    await expect(preview).toHaveCSS('transition-duration', '0s')
    await page.keyboard.press('Tab')
    await expect(link).toBeFocused()
    await expect(link).toHaveCSS('outline-style', 'solid')
  }

  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/poc\/dj-vinyl-player$/)
})
