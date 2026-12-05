import { expect, test } from '@playwright/test'
import { expectTonearmSeated, needle, observeRigidTonearm, tonearmPivot } from './tonearm-pad'

const audioOrigin = 'https://pub-e3e7d5ad35914c7f92be11355fa1b577.r2.dev'

test('spins silently, travels between real slots and shares transport state', async ({ page }, info) => {
  test.setTimeout(90000)
  const errors: string[] = []
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/poc/vinyl-player')
  const music = page.locator('.music')
  const disc = (title: string) => page.locator('.disc').filter({ has: page.locator('.record-face') }).and(page.locator('[data-track="' + title + '"]'))
  const dawaran = disc('DAWARAN')
  const lowkey = disc('Lowkey')
  const face = dawaran.locator('.record-face')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const deck = page.locator('.deck')
  const angle = () => face.evaluate(el => (el as HTMLElement).style.transform)
  await expect(music).toHaveAttribute('data-mode', 'idle')
  await expect(dawaran).toHaveAttribute('data-position', 'deck')
  const initial = await angle()
  await expect.poll(angle).not.toBe(initial)
  await expect(progress).toHaveValue('0')
  await expect(page.getByText('AUDIO', { exact: true })).toBeVisible()
  await page.locator('img').evaluateAll(images => Promise.all(images.map(img => img.decode())))
  await page.screenshot({ path: 'test-results/' + info.project.name + '-idle.png', fullPage: true })
  const tonearm = page.locator('.tonearm')
  const art = tonearm.locator('.arm-art')
  const restTransform = await tonearm.evaluate(el => getComputedStyle(el).transform)
  await art.click()
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await expect.poll(() => tonearm.evaluate(el => getComputedStyle(el).transform)).not.toBe(restTransform)
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(0.15)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(music).toHaveAttribute('data-mode', 'paused')
  const pausedTransform = await tonearm.evaluate(el => getComputedStyle(el).transform)
  expect(pausedTransform).not.toBe(restTransform)
  const pausedDisc = await angle()
  await expect.poll(angle).not.toBe(pausedDisc)
  expect(await tonearm.evaluate(el => getComputedStyle(el).transform)).toBe(pausedTransform)

  const viewport = page.viewportSize()!
  const motion = dawaran.evaluate(el => {
    const start = el.getBoundingClientRect()
    return new Promise<boolean>(resolve => {
      const observer = new MutationObserver(() => {
        const now = el.getBoundingClientRect()
        if (el.getAttribute('data-position') === 'flight' && Math.hypot(now.x - start.x, now.y - start.y) > 8) {
          observer.disconnect()
          resolve(true)
        }
      })
      observer.observe(el, { attributes: true, attributeFilter: ['style', 'data-position'] })
      setTimeout(() => { observer.disconnect(); resolve(false) }, 12000)
    })
  })
  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  // Attempt a second selection while the first transition owns the player.
  await page.getByRole('button', { name: 'Play Asil' }).evaluate((button: HTMLButtonElement) => button.click())
  expect(await motion).toBe(true)
  if (info.project.name === 'desktop') {
    await page.screenshot({ path: 'test-results/desktop-switching.png', fullPage: true })
    await page.setViewportSize({ width: 1180, height: 900 })
  }
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await expect(dawaran).toHaveAttribute('data-position', 'crate')
  await expect(lowkey).toHaveAttribute('data-position', 'deck')
  const crateSlot = page.getByRole('button', { name: 'Play DAWARAN' }).locator('.slot-circle')
  const crateRect = (await crateSlot.boundingBox())!
  const discRect = (await dawaran.boundingBox())!
  expect(Math.abs(crateRect.x - discRect.x)).toBeLessThan(2)
  expect(Math.abs(crateRect.y - discRect.y)).toBeLessThan(2)
  await page.setViewportSize(viewport)
  await page.getByRole('button', { name: 'Lowkey on turntable' }).scrollIntoViewIfNeeded()
  await deck.scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/' + info.project.name + '-playing.png', fullPage: true })

  await page.getByRole('slider', { name: 'Volume', exact: true }).fill('25')
  await expect(page.getByRole('slider', { name: 'Volume knob' })).toHaveValue('25')
  await page.getByRole('slider', { name: 'Volume knob' }).fill('60')
  await expect(page.getByRole('slider', { name: 'Volume', exact: true })).toHaveValue('60')
  await page.getByRole('button', { name: 'Next track' }).click()
  await expect(dawaran).toHaveAttribute('data-position', 'deck')
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await page.getByRole('button', { name: 'Previous track' }).click()
  await expect(lowkey).toHaveAttribute('data-position', 'deck')
  await expect(music).toHaveAttribute('data-mode', 'playing')

  await page.evaluate(() => {
    document.body.style.paddingBottom = '150vh'
    window.scrollTo(0, document.body.scrollHeight)
  })
  await expect(music).toHaveAttribute('data-visible', 'false')
  const hiddenPosition = Number(await progress.inputValue())
  await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(hiddenPosition + 0.2)
  await deck.scrollIntoViewIfNeeded()
  await expect(music).toHaveAttribute('data-visible', 'true')
  await page.getByRole('button', { name: 'STOP', exact: true }).click()
  await expect(music).toHaveAttribute('data-mode', 'stopped')
  await expect(progress).toHaveValue('0')
  await page.waitForTimeout(650)
  const stopped = await lowkey.locator('.record-face').getAttribute('style')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(music).toHaveAttribute('data-visible', 'false')
  await deck.scrollIntoViewIfNeeded()
  await expect(music).toHaveAttribute('data-visible', 'true')
  await page.waitForTimeout(250)
  await expect(lowkey.locator('.record-face')).toHaveAttribute('style', stopped!)
  await page.getByRole('button', { name: 'Eject' }).click()
  await expect(music).toHaveAttribute('data-mode', 'ejected')
  await expect(page.getByRole('button', { name: 'START', exact: true })).toBeDisabled()
  await expect(page.locator('.disc[data-position=deck]')).toHaveCount(0)
  await expect(page.locator('.disc[data-position=crate]')).toHaveCount(6)
  expect(await page.locator('img').evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0))).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('supports switching with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('link', { name: 'Vinyl Player', exact: true }).click()
  const face = page.locator('[data-track=DAWARAN] .record-face')
  await expect(page.locator('.music')).toHaveAttribute('data-visible', 'true')
  await expect(face).toHaveAttribute('style', 'transform: rotate(0deg)')
  await expect(page.locator('.tonearm img')).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  await expect(page.locator('.music')).toHaveAttribute('data-mode', 'playing')
  await expect(page.locator('[data-track=Lowkey]')).toHaveAttribute('data-position', 'deck')
  await expect(page.locator('.disc[data-position=flight]')).toHaveCount(0)
})

test('tracks groove position through playback, seeking and runout', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto('/poc/vinyl-player')
  const arm = page.locator('.tonearm')
  const grip = arm.locator('img')
  const tooltip = arm.locator('.arm-tooltip')
  const transport = page.locator('.stop')
  const music = page.locator('.music')
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const angle = () => arm.evaluate(el => {
    const matrix = new DOMMatrix(getComputedStyle(el).transform)
    return Math.atan2(matrix.b, matrix.a)
  })
  const radius = async () => {
    const rotation = await angle()
    // Measure the rendered stylus relative to the spindle in deck coordinates.
    const x = tonearmPivot.x + needle.x * Math.cos(rotation) - needle.y * Math.sin(rotation)
    const y = tonearmPivot.y + needle.x * Math.sin(rotation) + needle.y * Math.cos(rotation)
    return Math.hypot(x - 219, y - 217)
  }
  const expectGroove = async (percent: number) => {
    const expected = 331.08 * (0.48 - 0.195 * percent)
    await expect.poll(async () => Math.abs(await radius() - expected)).toBeLessThan(1.5)
  }
  const duration = () => progress.evaluate((input: HTMLInputElement) => Number(input.max))
  const seek = async (percent: number) => progress.fill(String(await duration() * percent))

  await expect(transport).toHaveText('STOP')
  await expect(arm).toHaveAttribute('data-hint', 'true')
  const rest = await angle()
  const expectRigid = await observeRigidTonearm(page)
  await expectTonearmSeated(page)
  if (info.project.name === 'mobile') {
    await grip.tap({ force: true })
  } else {
    await grip.hover({ force: true })
    await expect(tooltip).toHaveCSS('opacity', '1')
    await expect(tooltip).toHaveText('CLICK TO PLAY · DRAG TO SEEK')
    await arm.focus()
    await expect(arm.locator('.arm-art')).toHaveCSS('outline-width', '2px')
    await arm.press('Enter')
  }
  await expect(transport).toHaveText('STOP')
  await expect(arm).toHaveAttribute('data-hint', 'false')
  if (info.project.name === 'desktop') {
    await grip.hover({ force: true })
    await expect(tooltip).toHaveText('CLICK TO PAUSE · DRAG TO SEEK')
    await expect(tooltip).toHaveCSS('opacity', '1')
  }
  await expectGroove(0)
  const first = await angle()
  await expect.poll(angle).toBeGreaterThan(first + 0.00035)
  const second = await angle()
  await expect.poll(angle).toBeGreaterThan(second + 0.00035)

  for (const fraction of [0.25, 0.5, 0.75, 0.25]) {
    await seek(fraction)
    await expectGroove(fraction)
    if (process.env.POC_RECORD) await page.waitForTimeout(500)
  }

  if (info.project.name === 'mobile') await grip.tap({ force: true })
  else await arm.press('Space')
  await expect(music).toHaveAttribute('data-mode', 'paused')
  await expect(transport).toHaveText('STOP')
  const pausedAt = await progress.inputValue()
  const pausedAngle = await angle()
  await expectGroove(0.25)
  const face = page.locator('.disc[data-position=deck] .record-face')
  const pausedSpin = await face.getAttribute('style')
  await expect.poll(() => face.getAttribute('style')).not.toBe(pausedSpin)
  expect(await angle()).toBe(pausedAngle)
  await expect(progress).toHaveValue(pausedAt)
  if (process.env.POC_RECORD) await page.screenshot({ path: test.info().outputPath('paused.png'), fullPage: true })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(transport).toHaveText('STOP')
  await expectGroove(0.25)

  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(music).toHaveAttribute('data-mode', 'paused')
  await transport.click()
  await expect(music).toHaveAttribute('data-mode', 'stopped')
  await expect(progress).toHaveValue('0')
  await expect(transport).toHaveText('START')
  await expect.poll(angle).toBe(rest)
  await expectTonearmSeated(page)
  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  await expect(transport).toBeDisabled()
  await transport.evaluate((button: HTMLButtonElement) => button.click())
  await expect(transport).toHaveText('STOP')
  await expectGroove(0)

  // Check the inner groove before seeking away from the end.
  await seek(0.99)
  await expectGroove(1)
  await seek(0.75)
  await expectGroove(0.75)
  await expect(transport).toHaveText('STOP')
  // Let native playback reach the end on its own.
  await seek(0.995)
  await expectGroove(1)
  await expect(music).toHaveAttribute('data-mode', 'completed')
  await expectGroove(1)
  await expect(transport).toHaveText('STOP')
  await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'false')
  const completedSpin = await face.getAttribute('style')
  await expect.poll(() => face.getAttribute('style')).not.toBe(completedSpin)
  expect(Math.abs(Number(await progress.inputValue()) - await duration())).toBeLessThan(0.11)
  if (process.env.POC_RECORD) await page.screenshot({ path: test.info().outputPath('completed.png'), fullPage: true })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(music).toHaveAttribute('data-mode', 'playing')
  await expectGroove(0)
  await seek(0.997)
  await expect(music).toHaveAttribute('data-mode', 'completed')
  await transport.click()
  await expect(music).toHaveAttribute('data-mode', 'stopped')
  await expectTonearmSeated(page)
  await expectRigid()
  expect(errors).toEqual([])
})

test('synchronizes the deck indicators with playback', async ({ page }) => {
  await page.goto('/poc/vinyl-player')
  const led = page.locator('.deck-led')
  const lens = led.locator('circle')
  const transport = page.locator('.stop')
  const glow = () => led.evaluate(el => getComputedStyle(el, '::before').opacity)
  const expectIndicators = async (playing: boolean, running = playing) => {
    await expect(transport).toHaveText(running ? 'STOP' : 'START')
    await expect(transport).toHaveCSS('background-color', running ? 'rgb(229, 35, 54)' : 'rgb(36, 161, 72)')
    await expect(lens).toHaveCSS('fill', playing ? 'rgb(255, 41, 66)' : 'rgb(101, 19, 35)')
    await expect(led).toHaveCSS('background-image', /^conic-gradient/)
    await expect.poll(glow).toBe(playing ? '1' : '0')
  }

  await expectIndicators(false, true)
  await expect(transport).toHaveCSS('transition-property', 'background-color, translate, box-shadow')
  await expect(transport).toHaveCSS('transition-duration', '0.25s, 0.12s, 0.12s')
  await expect(lens).toHaveCSS('transition-duration', '0.25s')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expectIndicators(true)
  await page.locator('.tonearm img').click({ force: true })
  await expectIndicators(false, true)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expectIndicators(true)
  await page.getByRole('button', { name: 'Play Lowkey' }).click()
  await expect(transport).toBeDisabled()
  await expectIndicators(false)
  await expectIndicators(true)
  await transport.click()
  await expectIndicators(false)
  await page.getByRole('button', { name: 'Eject' }).click()
  await expect(page.locator('.music')).toHaveAttribute('data-mode', 'ejected')
  await expectIndicators(false)
  await expect(transport).toBeDisabled()
})

test('keeps all six original covers circular in the crate, in flight and on the deck', async ({ page }, info) => {
  const requests = new Set<string>()
  const verified: Record<string, number> = {}
  await page.addInitScript(() => {
    const elements: HTMLAudioElement[] = []
    Object.assign(window, { vinylTestAudio: elements })
    window.Audio = new Proxy(window.Audio, {
      construct(target, args: ConstructorParameters<typeof Audio>) {
        const element = new target(...args)
        elements.push(element)
        return element
      },
    })
  })
  const readAudio = () => page.evaluate(() => {
    const elements = (window as Window & { vinylTestAudio: HTMLAudioElement[] }).vinylTestAudio
    const audio = elements[0]
    return { count: elements.length, source: new URL(audio.currentSrc).pathname,
      paused: audio.paused, time: audio.currentTime, duration: audio.duration }
  })
  page.on('request', request => {
    if (request.url().startsWith(audioOrigin + '/')) requests.add(new URL(request.url()).pathname)
  })
  test.setTimeout(60000)
  await page.goto('/poc/vinyl-player')
  const expectCircular = async (position: 'crate' | 'flight' | 'deck') => {
    const geometry = await page.locator('.disc[data-position="' + position + '"] .record-art')
      .evaluateAll(labels => labels.map(label => {
        const css = getComputedStyle(label)
        const artwork = label.querySelector('img')!
        return {
          difference: Math.abs(parseFloat(css.width) - parseFloat(css.height)),
          shape: css.borderRadius,
          clipping: css.overflow,
          imageReady: artwork.complete && artwork.naturalWidth > 0,
          source: artwork.getAttribute('src')?.split('/').pop(),
        }
      }))
    expect(geometry.length).toBeGreaterThan(0)
    for (const label of geometry) {
      expect(label.difference).toBeLessThan(0.05)
      expect(label.shape).toBe('50%')
      expect(label.clipping).toBe('hidden')
      expect(label.imageReady).toBe(true)
    }
    return geometry.map(label => label.source)
  }

  await page.locator('.record-art img').evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())))
  await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'false')
  await page.screenshot({ path: 'test-results/' + info.project.name + '-refined-idle.png', fullPage: true })
  const mounted = new Set(await expectCircular('deck'))
  const inCrate = new Set(await expectCircular('crate'))
  const allowed = new Set(['/dawaran.mp3'])
  await expect.poll(() => [...requests]).toEqual([...allowed])
  expect(await readAudio()).toMatchObject({ count: 1, source: '/dawaran.mp3', paused: true, time: 0 })
  for (const [title, file] of [
    ['AlRawabi Anthem Remix', 'alrawabi'], ['Lowkey', 'lowkey'], ['Asil', 'asli'],
    ['3ARABIYA', '3arabiya'], ['966', '966'], ['DAWARAN', 'dawaran'],
  ]) {
    const slot = page.getByRole('button', { name: 'Play ' + title, exact: true })
    await expect(slot.locator('.slot-title')).toHaveText(title)
    await slot.click()
    await expect(page.locator('.disc[data-position=flight]')).toHaveCount(1)
    await expectCircular('flight')
    await expect(page.locator('.music')).toHaveAttribute('data-mode', 'playing')
    const source = '/' + file + '.mp3'
    allowed.add(source)
    expect([...requests].sort()).toEqual([...allowed].sort())
    await expect.poll(async () => (await readAudio()).time).toBeGreaterThan(0.15)
    const audio = await readAudio()
    expect(audio).toMatchObject({ count: 1, source, paused: false })
    expect(audio.duration).toBeGreaterThan(1)
    verified[file] = audio.duration
    await expect(page.locator('.meta-text strong')).toHaveText(title)
    await expect(page.getByRole('button', { name: title + ' on turntable', exact: true })).toBeDisabled()
    for (const artwork of await expectCircular('deck')) mounted.add(artwork)
    for (const artwork of await expectCircular('crate')) inCrate.add(artwork)
    if (title === 'AlRawabi Anthem Remix') {
      await expect(page.locator('.deck-led circle')).toHaveCSS('fill', 'rgb(255, 41, 66)')
      await page.screenshot({ path: 'test-results/' + info.project.name + '-refined-playing.png', fullPage: true })
    }
  }
  expect(mounted.size).toBe(6)
  expect(inCrate).toEqual(mounted)
  console.log(info.project.name + ' R2 durations (seconds): ' + JSON.stringify(verified))
})

test('can retry when the selected audio request fails', async ({ page }) => {
  const url = audioOrigin + '/dawaran.mp3'
  await page.route(url, route => route.abort())
  await page.goto('/poc/vinyl-player')
  await expect(page.getByRole('status')).toContainText('Audio could not load')
  await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'false')
  await page.unroute(url)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'true')
  await expect.poll(async () => Number(await page.getByRole('slider', { name: 'Playback progress' }).inputValue())).toBeGreaterThan(0.15)
})
