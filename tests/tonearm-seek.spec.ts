import { expect, test } from '@playwright/test'
import { expectTonearmSeated, needle, observeRigidTonearm, tonearmPivot as pivot } from './tonearm-pad'

test('seeks both ways through the playable grooves and restores transport state', async ({ page }, info) => {
  test.setTimeout(60000)
  await page.goto('/poc/vinyl-player')
  const music = page.locator('.music')
  const arm = page.locator('.tonearm')
  const grip = arm.locator('img')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const readDuration = () => progress.evaluate((input: HTMLInputElement) => Number(input.max))
  await expect.poll(readDuration).toBeGreaterThan(1)
  const duration = await readDuration()
  const deckFrame = page.locator('.deck')
  const face = page.locator('.disc[data-position=deck] .record-face')
  const stop = page.locator('.stop')
  const led = page.locator('.deck-led')
  const sheen = page.locator('.record-sheen')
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
  const expectRigid = await observeRigidTonearm(page)
  const spindle = { x: 219 - pivot.x, y: 217 - pivot.y }
  const radians = (fraction: number) => {
    const length = Math.hypot(needle.x, needle.y)
    const distance = Math.hypot(spindle.x, spindle.y)
    const radius = 331.08 * (.48 - .195 * fraction)
    return Math.atan2(spindle.y, spindle.x) - Math.atan2(needle.y, needle.x) -
      Math.acos((length ** 2 + distance ** 2 - radius ** 2) / (2 * length * distance))
  }

  const rest = await rotation()
  const parkedOutside = rest + .09
  const stylusRadius = (angle: number) => Math.hypot(
    needle.x * Math.cos(angle) - needle.y * Math.sin(angle) - spindle.x,
    needle.x * Math.sin(angle) + needle.y * Math.cos(angle) - spindle.y,
  )
  async function expectSpinning() {
    const rate = await face.evaluate(async element => {
      const angle = () => Number((element as HTMLElement).style.transform.match(/rotate\(([^d]+)/)?.[1])
      const first = angle()
      const start = performance.now()
      await new Promise(resolve => setTimeout(resolve, 220))
      return (((angle() - first) + 360) % 360) * 1000 / (performance.now() - start)
    })
    expect(rate).toBeGreaterThan(130)
    expect(rate).toBeLessThan(260)
  }

  async function drag(fraction: number | null, keepSpinning = false) {
    await deckFrame.scrollIntoViewIfNeeded()
    await expect(arm).toBeEnabled()
    const deck = (await deckFrame.boundingBox())!
    const from = await gripPoint()
    const x = (from.x - deck.x) * 664 / deck.width - pivot.x
    const y = (from.y - deck.y) * 451 / deck.height - pivot.y
    const target = fraction === null ? parkedOutside : radians(fraction)
    const delta = target - await rotation() + (fraction === 0 ? .004 : fraction === 1 ? .025 : 0)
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
    await expect(arm).toHaveCSS('animation-name', 'none')
    await expect(grip).toHaveCSS('filter', /sepia\(0\.8\)/)
    await expect.poll(async () => Math.abs(await rotation() - target)).toBeLessThan(.012)
    if (fraction !== null) {
      await expect.poll(async () => Math.abs(Number(await progress.inputValue()) - duration * fraction)).toBeLessThan(fraction === 0 ? 5 : 3)
      const stamp = await progress.getAttribute('aria-valuetext')
      const [minutes, seconds] = stamp!.split(':').map(Number)
      expect(Math.abs(minutes * 60 + seconds - duration * fraction)).toBeLessThan(5)
    } else {
      expect(stylusRadius(await rotation())).toBeGreaterThan(331.08 / 2)
    }
    const heldTime = await progress.inputValue()
    if (keepSpinning) await expectSpinning()
    if (fraction === null) await expect(progress).toHaveValue(heldTime)
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.mouse.up()
    await expect(arm).not.toHaveAttribute('data-dragging')
    await expect(music).toHaveAttribute('data-mode', fraction === null ? 'parked' : fraction === 1 ? 'completed' : 'playing')
    if (fraction !== null) {
      expect(Math.abs(Number(await progress.inputValue()) - duration * fraction)).toBeLessThan(5)
      await expect(stop).toHaveText('STOP')
      await expect(led).toHaveAttribute('data-lit', String(fraction !== 1))
    }
    if (fraction === null) {
      await expect.poll(rotation).toBeCloseTo(rest, 3)
      await expectTonearmSeated(page)
      await expect(progress).toHaveValue(heldTime)
    }
  }

  for (const fraction of [0, .25, .5, .75, 1]) await drag(fraction)
  await expect(music).toHaveAttribute('data-mode', 'completed')
  await expect.poll(rotation).toBeCloseTo(radians(1), 3)
  await drag(.5)
  await clickArm()
  await expect(music).toHaveAttribute('data-mode', 'paused')
  const pausedRotation = await rotation()
  await expectSpinning()
  expect(await rotation()).toBe(pausedRotation)
  await drag(.25)
  const resumedAt = Number(await progress.inputValue())
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(resumedAt + .2)
  const reflectionBox = await sheen.boundingBox()
  await drag(null, true)
  await expect(stop).toHaveText('STOP')
  await expect(led).toHaveAttribute('data-lit', 'false')
  await expectSpinning()
  expect(await sheen.boundingBox()).toEqual(reflectionBox)
  await expect(sheen).toHaveCSS('transform', 'none')
  const recordBox = (await page.locator('.disc[data-position=deck]').boundingBox())!
  for (const coordinate of ['x', 'y', 'width', 'height'] as const) {
    expect(reflectionBox![coordinate]).toBeCloseTo(recordBox[coordinate], 0)
  }
  await page.screenshot({ path: 'test-results/reflection-' + info.project.name + '.png', fullPage: true })

  await drag(.75, true)
  await expect(stop).toHaveText('STOP')
  await expect(led).toHaveAttribute('data-lit', 'true')
  await stop.click()
  await expect(music).toHaveAttribute('data-mode', 'stopped')
  await expect(led).toHaveAttribute('data-lit', 'false')
  await expect(progress).toHaveValue('0')
  await expect.poll(rotation).toBeCloseTo(rest, 3)
  await page.waitForTimeout(250)
  const stopped = await face.getAttribute('style')
  await page.waitForTimeout(220)
  await expect(face).toHaveAttribute('style', stopped!)

  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  await expect(page.locator('.disc[data-position=flight]')).toHaveCount(1)
  await expect(sheen).toBeHidden()
  await expect(page.locator('[data-track=Lowkey]')).toHaveAttribute('data-position', 'deck')
  await expect(sheen).toBeVisible()
  await expect(sheen).toHaveCount(1)
  await expect(stop).toHaveText('STOP')
  await page.getByRole('button', { name: 'Eject' }).click()
  await expect(music).toHaveAttribute('data-mode', 'ejected')
  await expect(sheen).toBeHidden()
  await expectTonearmSeated(page)
  await expectRigid()
})

test('gold attention wiggles independently until the first tonearm interaction', async ({ page }, info) => {
  await page.goto('/poc/vinyl-player')
  const arm = page.locator('.tonearm')
  const art = arm.locator('img')
  const music = page.locator('.music')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  await expect(arm).toHaveAttribute('data-gold', 'true')
  await expect(art).toHaveCSS('filter', /sepia\(0\.46\)/)
  await expect(arm).toHaveCSS('animation-duration', '4s')
  const transform = await arm.evaluate(el => getComputedStyle(el).transform)
  async function expectWiggleAfter(time: number) {
    await page.waitForFunction(minimum => {
      const button = document.querySelector('.tonearm')!
      const animation = button.getAnimations().find(item => (item as CSSAnimation).animationName === 'arm-hint')
      return Number(animation?.currentTime) >= minimum && parseFloat(getComputedStyle(button).rotate) !== 0
    }, time, { timeout: 7000 })
  }
  await expectWiggleAfter(0)
  await expect(music).toHaveAttribute('data-mode', 'idle')
  await expect(progress).toHaveValue('0')
  await expect(arm).toHaveCSS('transform', transform)
  await expectWiggleAfter(4000)
  await page.screenshot({ path: 'test-results/gold-' + info.project.name + '.png', fullPage: true })
  if (info.project.name === 'desktop') {
    await art.hover({ force: true })
    await expect(art).toHaveCSS('filter', /sepia\(0\.67\)/)
    await page.mouse.move(0, 0)
    await expect(art).toHaveCSS('filter', /sepia\(0\.46\)/)
    await arm.press('Enter')
  } else await art.tap({ force: true })
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await expect(arm).toHaveAttribute('data-gold', 'false')
  await expect(arm).toHaveCSS('animation-name', 'none')
  await expect(art).toHaveCSS('filter', /sepia\(0\)/)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(arm).toHaveAttribute('data-hint', 'true')
  await expect(arm).toHaveCSS('animation-name', 'none')
})
