import { expect, test } from '@playwright/test'

test('seeks both ways through the playable grooves and restores transport state', async ({ page }, info) => {
  await page.goto('/poc/vinyl-player')
  const music = page.locator('.music')
  const arm = page.locator('.tonearm')
  const grip = arm.locator('img')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const deckFrame = page.locator('.deck')
  const mobile = info.project.name === 'mobile'
  const cdp = mobile ? await page.context().newCDPSession(page) : null
  async function gripPoint() {
    const hit = (await grip.boundingBox())!
    return { x: hit.x + hit.width / 2, y: hit.y + hit.height / 2 }
  }
  async function clickArm() {
    const hit = await gripPoint()
    if (mobile) await page.touchscreen.tap(hit.x, hit.y)
    else await page.mouse.click(hit.x, hit.y)
  }
  const rotation = () => arm.evaluate(element => {
    const matrix = new DOMMatrix(getComputedStyle(element).transform)
    return Math.atan2(matrix.b, matrix.a)
  })
  const pivot = { x: 333.36 + 204.073 * .802, y: 6.91 + 332.397 * .164 }
  const needle = { x: 355.6 - pivot.x, y: 313.9 - pivot.y }
  const spindle = { x: 219 - pivot.x, y: 217 - pivot.y }
  const radians = (fraction: number) => {
    const length = Math.hypot(needle.x, needle.y)
    const distance = Math.hypot(spindle.x, spindle.y)
    const radius = 331.08 * (.48 - .195 * fraction)
    return Math.atan2(spindle.y, spindle.x) - Math.atan2(needle.y, needle.x) -
      Math.acos((length ** 2 + distance ** 2 - radius ** 2) / (2 * length * distance))
  }

  async function drag(fraction: number, wasPlaying = false) {
    await deckFrame.scrollIntoViewIfNeeded()
    const deck = (await deckFrame.boundingBox())!
    const from = await gripPoint()
    const x = (from.x - deck.x) * 664 / deck.width - pivot.x
    const y = (from.y - deck.y) * 451 / deck.height - pivot.y
    const delta = radians(fraction) - await rotation() + (fraction === 0 ? -.025 : fraction === 1 ? .025 : 0)
    const destination = (movement: number) => ({
      x: deck.x + (pivot.x + x * Math.cos(movement) - y * Math.sin(movement)) * deck.width / 664,
      y: deck.y + (pivot.y + x * Math.sin(movement) + y * Math.cos(movement)) * deck.height / 451,
    })
    const to = destination(delta)
    // Crossing the threshold first also exercises endpoint seeks from a nearby groove.
    const nudge = destination(delta < 0 ? -.2 : .2)
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [nudge] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] })
    } else {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(nudge.x, nudge.y, { steps: 3 })
      await page.mouse.move(to.x, to.y, { steps: 3 })
    }
    await expect(arm).toHaveAttribute('data-dragging', 'true')
    await expect(music).toHaveAttribute('data-mode', 'paused')
    await expect.poll(async () => Math.abs(await rotation() - radians(fraction))).toBeLessThan(.012)
    await expect.poll(async () => Math.abs(Number(await progress.inputValue()) - 180 * fraction)).toBeLessThan(3)
    const stamp = await progress.getAttribute('aria-valuetext')
    const [minutes, seconds] = stamp!.split(':').map(Number)
    expect(Math.abs(minutes * 60 + seconds - 180 * fraction)).toBeLessThan(4)
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
    await expect(arm).not.toHaveAttribute('data-dragging')
    await expect(music).toHaveAttribute('data-mode', wasPlaying ? 'playing' : 'paused')
  }

  for (const fraction of [0, .25, .5, .75, 1, .5]) await drag(fraction)
  await clickArm()
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await drag(.25, true)
  const resumedAt = Number(await progress.inputValue())
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(resumedAt + .2)
  await clickArm()
  await expect(music).toHaveAttribute('data-mode', 'paused')
})
