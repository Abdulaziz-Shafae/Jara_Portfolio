import { expect, test, type Page } from '@playwright/test'
import { restAngle } from '../src/Turntable'

type Cue = { id: number; seconds: number; loop: boolean; resting: boolean; scale: number; flight: number; loaded: string | undefined }
type Probe = { cues: Cue[]; stops: number[]; scratchRates: number[] }

async function probeAudio(page: Page) {
  await page.addInitScript(parkedAngle => {
    const log: Probe = { cues: [], stops: [], scratchRates: [] }
    Object.assign(window, { soundProbe: log })
    const ids = new WeakMap<AudioBufferSourceNode, number>()
    const start = AudioBufferSourceNode.prototype.start
    const stop = AudioBufferSourceNode.prototype.stop
    const create = AudioContext.prototype.createBufferSource
    AudioContext.prototype.createBufferSource = function () {
      const source = create.call(this)
      const target = source.playbackRate.setTargetAtTime.bind(source.playbackRate)
      source.playbackRate.setTargetAtTime = (value, time, constant) => {
        log.scratchRates.push(value)
        return target(value, time, constant)
      }
      return source
    }
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      const arm = document.querySelector('.tonearm')!
      const matrix = new DOMMatrix(getComputedStyle(arm).transform)
      const id = log.cues.length
      ids.set(this, id)
      log.cues.push({
        id, seconds: this.buffer!.duration, loop: this.loop,
        resting: Math.abs(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI - parkedAngle) < 0.01,
        scale: Math.hypot(matrix.a, matrix.b),
        flight: document.querySelectorAll('.disc[data-position=flight]').length,
        loaded: document.querySelector<HTMLElement>('.platter-overlay')?.dataset.loaded,
      })
      return start.apply(this, args)
    }
    AudioBufferSourceNode.prototype.stop = function (...args: Parameters<typeof stop>) {
      log.stops.push(ids.get(this)!)
      return stop.apply(this, args)
    }
  }, restAngle)
  return () => page.evaluate(() => (window as Window & { soundProbe: Probe }).soundProbe)
}

test('auditions the effects and persists, copies and resets settings', async ({ page, context }) => {
  const read = await probeAudio(page)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/poc/vinyl-player')
  const gear = page.getByRole('button', { name: 'Sound effects settings' })
  await gear.click()
  expect((await read()).cues).toHaveLength(0)
  const enabled = page.getByRole('checkbox', { name: 'Enable sound effects' })
  await expect(enabled).toBeChecked()

  const initial = {
    'Needle Drop': 50, 'Needle Lift': 50, 'Vinyl Scratch': 7, 'Vinyl Crackle': 6,
    'Button Click': 50, 'Record Placement': 44, 'Record Removal': 42, 'Volume Knob': 15,
  }
  for (const [index, [name, value]] of Object.entries(initial).entries()) {
    await expect(page.getByRole('slider', { name, exact: true })).toHaveValue(String(value))
    await page.getByRole('button', { name: 'Preview ' + name, exact: true }).click()
    await expect.poll(async () => (await read()).cues.length).toBe(index + 1)
  }
  expect((await read()).cues.map(cue => Number(cue.seconds.toFixed(2)))).toEqual([.24, .24, 1.13, 7, .24, .24, .24, .04])

  const scratch = page.getByRole('slider', { name: 'Vinyl Scratch', exact: true })
  const detent = page.getByRole('slider', { name: 'Volume Knob', exact: true }).and(page.locator('.vinyl-effects-panel input'))
  await scratch.press('End')
  await detent.fill('35')
  await page.getByRole('button', { name: 'Copy Settings as JSON' }).click()
  await expect(page.getByText('Settings copied.')).toBeVisible()
  const copied = await page.evaluate(async () => JSON.parse(await navigator.clipboard.readText()))
  expect(copied).toMatchObject({ enabled: true, volumes: { scratch: 100, crackle: 6, volumeKnob: 35 } })
  await page.getByRole('checkbox', { name: 'Enable sound effects' }).uncheck()
  await expect(page.getByRole('button', { name: 'Preview Vinyl Scratch' })).toBeDisabled()
  await page.reload()
  await gear.click()
  await expect(scratch).toHaveValue('100')
  await expect(detent).toHaveValue('35')
  await expect(page.getByRole('checkbox', { name: 'Enable sound effects' })).not.toBeChecked()
  await page.getByRole('button', { name: 'Reset to Defaults' }).click()
  for (const [name, value] of Object.entries(initial)) {
    await expect(page.getByRole('slider', { name, exact: true })).toHaveValue(String(value))
  }
  await expect(page.getByRole('checkbox', { name: 'Enable sound effects' })).toBeChecked()
})

test('tracks circular knob gestures, stops and detents', async ({ page, hasTouch, browserName }) => {
  const read = await probeAudio(page)
  await page.goto('/poc/vinyl-player')
  const knob = page.locator('.knob input')
  const slider = page.getByRole('slider', { name: 'Volume', exact: true })
  const angle = () => page.locator('.knob span').evaluate(el => (el as HTMLElement).style.transform)
  await knob.scrollIntoViewIfNeeded()
  const box = (await knob.boundingBox())!
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const radius = box.width * 0.4
  const point = { x: center.x + radius, y: center.y }
  const around = (degrees: number) => ({ x: center.x + radius * Math.cos(degrees * Math.PI / 180), y: center.y + radius * Math.sin(degrees * Math.PI / 180) })
  const cdp = hasTouch && browserName === 'chromium' ? await page.context().newCDPSession(page) : null
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  else {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
  }
  await expect(knob).toHaveValue('80')
  const next = around(-54)
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [next] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await page.mouse.move(next.x, next.y)
    await page.mouse.up()
  }
  const damped = Number(await knob.inputValue())
  expect(damped).toBeLessThan(80)
  expect(damped).toBeGreaterThanOrEqual(59)
  expect(damped).toBeLessThanOrEqual(61)
  await expect(slider).toHaveValue(String(damped))
  await slider.fill('50')
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  else { await page.mouse.move(point.x, point.y); await page.mouse.down() }
  for (const degrees of [45, 90, 45, -45, -90, -135, -179, 179, 135]) {
    const target = around(degrees)
    if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] })
    else await page.mouse.move(target.x, target.y)
  }
  await expect(knob).toHaveValue('50')
  const nearCenter = { x: center.x + 1, y: center.y + 1 }
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [nearCenter] })
  else await page.mouse.move(nearCenter.x, nearCenter.y)
  await expect(knob).toHaveValue('50')
  if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  else await page.mouse.up()
  await expect(slider).toHaveValue(await knob.inputValue())
  await knob.press('Home')
  await knob.press('ArrowLeft')
  await expect(slider).toHaveValue('0')
  expect(await angle()).toBe('rotate(-135deg)')
  await knob.press('End')
  await knob.press('ArrowRight')
  await expect(slider).toHaveValue('100')
  expect(await angle()).toBe('rotate(135deg)')

  await slider.fill('84')
  await page.waitForTimeout(100)
  const cues = (await read()).cues.length
  await knob.press('ArrowRight')
  await expect.poll(async () => (await read()).cues.length).toBe(cues + 1)
  expect((await read()).cues.at(-1)?.seconds).toBeCloseTo(.04)
  await knob.press('ArrowRight')
  expect((await read()).cues).toHaveLength(cues + 1)
  await page.waitForTimeout(100)
  await knob.press('ArrowLeft')
  await expect.poll(async () => (await read()).cues.length).toBe(cues + 2)
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('')
})

test('synchronizes contact, record transfer and touch or mouse scratching with independent music', async ({ page }, info) => {
  test.setTimeout(60000)
  const read = await probeAudio(page)
  await page.goto('/poc/vinyl-player')
  const music = page.locator('.music')
  const stop = page.locator('.stop')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const gear = page.getByRole('button', { name: 'Sound effects settings' })
  await expect.poll(() => progress.evaluate((element: HTMLInputElement) => Number(element.max))).toBeGreaterThan(1)

  await expect(stop).toHaveText('STOP')
  await stop.click()
  await expect(stop).toHaveText('START')
  await expect(stop).toBeEnabled()
  const idleCues = (await read()).cues.length
  await stop.click()
  await expect(music).toHaveAttribute('data-mode', 'playing')
  const start = (await read()).cues.slice(idleCues)
  expect(start).toHaveLength(3)
  expect(start[0]).toMatchObject({ resting: true, loop: false })
  expect(start[1]).toMatchObject({ resting: false, loop: false })
  expect(start[1].scale).toBeCloseTo(1, 4)
  expect(start[2]).toMatchObject({ seconds: 7, loop: true })
  await progress.press('Home')
  await page.waitForTimeout(350)
  expect((await read()).cues).toHaveLength(idleCues + 3)

  const arm = page.locator('.tonearm')
  const deck = page.locator('.deck')
  await deck.scrollIntoViewIfNeeded()
  const art = (await arm.locator('img').boundingBox())!
  const frame = (await deck.boundingBox())!
  const from = { x: art.x + art.width / 2, y: art.y + art.height / 2 }
  const pivot = { x: 333.36 + 204.073 * .802, y: 6.91 + 332.397 * .164 }
  const x = (from.x - frame.x) * 664 / frame.width - pivot.x
  const y = (from.y - frame.y) * 451 / frame.height - pivot.y
  const destination = (angle: number) => ({
    x: frame.x + (pivot.x + x * Math.cos(angle) - y * Math.sin(angle)) * frame.width / 664,
    y: frame.y + (pivot.y + x * Math.sin(angle) + y * Math.cos(angle)) * frame.height / 451,
  })
  const touch = info.project.name === 'mobile' ? await page.context().newCDPSession(page) : null
  if (touch) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [destination(.085)] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [destination(.17)] })
  } else {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    const to = destination(.17)
    await page.mouse.move(to.x, to.y, { steps: 5 })
  }
  const during = await read()
  const scratch = during.cues.find(cue => cue.loop && Math.abs(cue.seconds - 1.13) < .001)
  expect(scratch).toBeDefined()
  expect(during.stops).not.toContain(scratch!.id)
  expect(during.scratchRates.length).toBeGreaterThan(0)
  const atRelease = Number(await progress.inputValue())
  if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await page.mouse.up()
  expect((await read()).stops).toContain(scratch!.id)
  await expect(music).toHaveAttribute('data-mode', 'playing')

  await gear.click()
  await page.getByRole('checkbox', { name: 'Enable sound effects' }).uncheck()
  expect((await read()).stops).toContain(start[2].id)
  const count = (await read()).cues.length
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(atRelease + .2)
  await expect(page.getByRole('slider', { name: 'Volume', exact: true })).toHaveValue('80')
  await page.getByRole('checkbox', { name: 'Enable sound effects' }).check()
  await gear.click()
  expect((await read()).cues).toHaveLength(count + 1)

  await stop.click()
  await expect(stop).toBeEnabled()
  const halted = (await read()).cues
  expect(halted.slice(count + 1)).toHaveLength(2)
  expect(halted.at(-1)).toMatchObject({ resting: false, loop: false })

  const beforeTransfer = halted.length
  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  await expect(music).toHaveAttribute('data-mode', 'playing')
  const transfer = (await read()).cues.slice(beforeTransfer)
  expect(transfer).toHaveLength(4)
  expect(transfer[0]).toMatchObject({ flight: 1, loaded: 'false', resting: true })
  expect(transfer[1]).toMatchObject({ flight: 0, loaded: 'true', resting: true })
  expect(transfer[2]).toMatchObject({ resting: false, loop: false })
  expect(transfer[3]).toMatchObject({ seconds: 7, loop: true })
})
