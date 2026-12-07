import { expect, test } from '@playwright/test'

const widths = [320, 375, 390, 430, 768, 1024, 1440, 1920]
const routes = ['/poc/dj-vinyl-player', '/poc/global-dj-vinyl-player/music']
const selectors = '.dj-body,.dj-printed-art img,.dj-wheel,.dj-power,.dj-knob-scale,.dj-knob-wrap > span,.dj-left-actions button,.dj-display,.dj-tempo > *,.dj-transport button,.dj-pad'

test('both DJ routes use the same proportional hardware and artwork', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  test.setTimeout(90000)
  const deck = page.locator('.dj-deck')
  let canonical: number[][] | undefined
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1050 })
    for (const route of routes) {
      await page.goto(route)
      await page.evaluate(() => document.fonts.ready)
      if (route.includes('global-dj')) await expect(deck.locator('.dj-shared-record')).toHaveAttribute('data-presentation', 'inline')
      const measured = await deck.evaluate(async (el, selectors) => {
        const artwork = el.querySelector<HTMLImageElement>('.dj-printed-art img')!
        await artwork.decode()
        const box = el.getBoundingClientRect()
        const controls = [...el.querySelectorAll(selectors)].map(control => {
          const rect = control.getBoundingClientRect()
          return [(rect.left - box.left) / box.width, (rect.top - box.top) / box.height, rect.width / box.width, rect.height / box.height]
        })
        return {
          controls, ratio: box.width / box.height, fits: box.right <= innerWidth && box.left >= 0,
          overflow: document.documentElement.scrollWidth - innerWidth, artwork: new URL(artwork.currentSrc).pathname,
        }
      }, selectors)
      expect(measured.artwork).toBe('/music/dj-ink-r21.png')
      expect(measured.fits).toBe(true)
      expect(measured.overflow).toBeLessThanOrEqual(0)
      expect(measured.ratio).toBeCloseTo(1.5, 4)
      canonical ??= measured.controls
      expect(measured.controls).toHaveLength(canonical.length)
      measured.controls.forEach((control, i) => control.forEach((value, j) => expect(value).toBeCloseTo(canonical![i][j], 4)))
      if (width === 1440) {
        const overlaps = await deck.evaluate((el, selectors) => {
          const art = el.querySelector<HTMLImageElement>('.dj-printed-art img')!
          const canvas = document.createElement('canvas')
          canvas.width = art.naturalWidth
          canvas.height = art.naturalHeight
          const context = canvas.getContext('2d')!
          context.drawImage(art, 0, 0)
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
          const box = art.getBoundingClientRect()
          const sx = canvas.width / box.width
          const sy = canvas.height / box.height
          return [...el.querySelectorAll(selectors)].slice(2).flatMap(control => {
            const r = control.getBoundingClientRect()
            const left = (r.left - box.left) * sx
            const top = (r.top - box.top) * sy
            const w = r.width * sx
            const h = r.height * sy
            const round = control.matches('.dj-wheel,.dj-knob-scale')
            for (let y = Math.max(0, Math.ceil(top)); y < Math.min(canvas.height, top + h); y++) {
              for (let x = Math.max(0, Math.ceil(left)); x < Math.min(canvas.width, left + w); x++) {
                if (round && ((x - left - w / 2) / (w / 2)) ** 2 + ((y - top - h / 2) / (h / 2)) ** 2 > 1) continue
                if (data[(y * canvas.width + x) * 4 + 3] > 100) return [control.className]
              }
            }
            return []
          })
        }, selectors)
        expect(overlaps).toEqual([])
      }
    }
  }
})

test('the floating record stays aligned to its control at a scaled deck width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/poc/global-dj-vinyl-player/music')
  const record = page.locator('.dj-shared-record')
  await expect(record).toHaveAttribute('data-presentation', 'inline')
  await page.getByRole('link', { name: 'fashion', exact: true }).click()
  const button = page.locator('.global-player-dock .global-vinyl')
  for (const presentation of ['mini', 'expanded']) {
    await expect(record).toHaveAttribute('data-presentation', presentation)
    await expect(record).not.toHaveAttribute('data-travelling', 'true')
    await expect.poll(async () => {
      const [r, b] = await Promise.all([record.boundingBox(), button.boundingBox()])
      if (!r || !b) return Infinity
      return Math.max(Math.abs(r.x - b.x), Math.abs(r.y - b.y), Math.abs(r.width - b.width), Math.abs(r.height - b.height))
    }).toBeLessThan(1)
    if (presentation === 'mini') await page.getByRole('button', { name: 'Open Now Playing' }).click()
  }
})
