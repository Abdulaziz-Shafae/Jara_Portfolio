import { expect, test, type Page } from '@playwright/test'
import { tonearmPivot } from './tonearm-pad'
import { grooveAngle } from '../src/Turntable'

const duration = 24
const sampleRate = 8000
const samples = Buffer.alloc(44 + duration * sampleRate * 2)
samples.write('RIFF', 0)
samples.writeUInt32LE(samples.length - 8, 4)
samples.write('WAVEfmt ', 8)
samples.writeUInt32LE(16, 16)
samples.writeUInt16LE(1, 20)
samples.writeUInt16LE(1, 22)
samples.writeUInt32LE(sampleRate, 24)
samples.writeUInt32LE(sampleRate * 2, 28)
samples.writeUInt16LE(2, 32)
samples.writeUInt16LE(16, 34)
samples.write('data', 36)
samples.writeUInt32LE(samples.length - 44, 40)

async function holdAudio(page: Page, file: string, appleTouch = false) {
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('https://pub-*/**/*.mp3', async route => {
    if (new URL(route.request().url()).pathname === '/' + file) await gate
    const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? '')
    const from = range ? Number(range[1]) : 0
    const to = range?.[2] ? Number(range[2]) : samples.length - 1
    await route.fulfill({
      status: range ? 206 : 200,
      contentType: 'audio/wav',
      body: samples.subarray(from, to + 1),
      headers: {
        'cache-control': 'no-store', 'accept-ranges': 'bytes',
        ...(range ? { 'content-range': 'bytes ' + from + '-' + to + '/' + samples.length } : {}),
      },
    })
  })
  await page.addInitScript(primeOnTouch => {
    if (primeOnTouch) Object.defineProperty(navigator, 'platform', { value: 'iPhone' })
    const probe: { requests: boolean[]; started: number[] } = { requests: [], started: [] }
    Object.assign(window, { coldAudio: probe })
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      probe.requests.push(navigator.userActivation.isActive)
      if (probe.requests.length === 1) {
        const sample = () => {
          if (!this.muted && !this.paused && !this.seeking && this.readyState >= 3) {
            probe.started.push(this.currentTime)
            this.removeEventListener('playing', sample)
            this.removeEventListener('volumechange', sample)
          }
        }
        this.addEventListener('playing', sample)
        this.addEventListener('volumechange', sample)
      }
      return play.call(this)
    }
  }, appleTouch)
  return { release, read: () => page.evaluate(() =>
    (window as Window & { coldAudio: { requests: boolean[]; started: number[] } }).coldAudio) }
}

async function dragOnMobile(page: Page, fraction: number, cancel = false) {
  const cdp = await page.context().newCDPSession(page)
  try {
    const deck = page.locator('.deck')
    const arm = page.locator('.tonearm')
    await deck.scrollIntoViewIfNeeded()
    const frame = (await deck.boundingBox())!
    const grip = (await arm.locator('.arm-art').boundingBox())!
    const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 }
    const current = await arm.evaluate(el => {
      const matrix = new DOMMatrix(getComputedStyle(el).transform)
      return Math.atan2(matrix.b, matrix.a)
    })
    const movement = grooveAngle(fraction, 1) * Math.PI / 180 - current
    const x = (from.x - frame.x) * 664 / frame.width - tonearmPivot.x
    const y = (from.y - frame.y) * 451 / frame.height - tonearmPivot.y
    const to = {
      x: frame.x + (tonearmPivot.x + x * Math.cos(movement) - y * Math.sin(movement)) * frame.width / 664,
      y: frame.y + (tonearmPivot.y + x * Math.sin(movement) + y * Math.cos(movement)) * frame.height / 451,
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] })
    await expect(arm).toHaveAttribute('data-dragging', 'true')
    await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] })
    await expect(arm).not.toHaveAttribute('data-held')
  } finally {
    await cdp.detach()
  }
}

test.describe('cold mobile audio', () => {
  test.skip(({ browserName, hasTouch }) => browserName !== 'chromium' || !hasTouch, 'uses Chromium native touch input')

  for (const afterSwitch of [false, true]) {
    test(afterSwitch ? 'keeps the first drag on a newly selected record' : 'starts from the first cold drag without a second gesture', async ({ page }) => {
      const audio = await holdAudio(page, afterSwitch ? 'lowkey.mp3' : 'dawaran.mp3')
      try {
        await page.goto('/poc/vinyl-player')
        const arm = page.locator('.tonearm')
        const led = page.locator('.deck-led')
        const progress = page.getByRole('slider', { name: 'Playback progress' })
        if (afterSwitch) {
          await page.getByRole('button', { name: 'Play Lowkey', exact: true }).tap()
          await expect(page.locator('.meta-text strong')).toHaveText('Lowkey')
          await expect(arm).toBeEnabled()
          expect((await audio.read()).requests).toEqual([true])
        }
        await expect(progress).toHaveAttribute('max', '1')
        const panel = page.locator('.panel')
        await page.evaluate(() => document.fonts.ready)
        const height = await panel.evaluate(el => el.clientHeight)
        const fraction = .56
        await dragOnMobile(page, fraction)
        const placed = await arm.evaluate(el => getComputedStyle(el).transform)
        await expect(page.getByRole('status')).toHaveCount(0)
        await expect(led).toHaveAttribute('data-lit', 'false')
        expect(await panel.evaluate(el => el.clientHeight)).toBe(height)
        expect((await audio.read()).requests).toEqual(afterSwitch ? [true, true] : [true])
        expect(await arm.evaluate(el => getComputedStyle(el).transform)).toBe(placed)
        audio.release()
        await expect(led).toHaveAttribute('data-lit', 'true')
        await expect.poll(async () => (await audio.read()).started.length).toBe(1)
        const started = (await audio.read()).started[0]
        expect(Math.abs(started - fraction * duration)).toBeLessThan(0.7)
        expect(Math.abs(Number(await progress.inputValue()) - started)).toBeLessThan(1)
        await expect(page.getByRole('status')).toHaveCount(0)
      } finally {
        audio.release()
      }
    })
  }

  test('does not start audio on a cancelled cold touch', async ({ page }) => {
    const audio = await holdAudio(page, 'dawaran.mp3')
    try {
      await page.goto('/poc/vinyl-player')
      await dragOnMobile(page, .42, true)
      expect((await audio.read()).requests).toEqual([])
      audio.release()
      const progress = page.getByRole('slider', { name: 'Playback progress' })
      await expect.poll(async () => Number(await progress.inputValue())).toBeGreaterThan(9)
      await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'false')
    } finally {
      audio.release()
    }
  })

  test('primes the same media element silently on the first Apple touch', async ({ page }) => {
    const audio = await holdAudio(page, 'dawaran.mp3', true)
    try {
      await page.goto('/poc/vinyl-player')
      await dragOnMobile(page, .48)
      expect((await audio.read()).requests).toHaveLength(2)
      expect((await audio.read()).started).toEqual([])
      audio.release()
      await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'true')
      await expect.poll(async () => (await audio.read()).started.length).toBe(1)
      expect(Math.abs((await audio.read()).started[0] - .48 * duration)).toBeLessThan(.7)
    } finally {
      audio.release()
    }
  })

  test('STOP clears a pending cold groove before the audio arrives', async ({ page }) => {
    const audio = await holdAudio(page, 'dawaran.mp3')
    try {
      await page.goto('/poc/vinyl-player')
      await dragOnMobile(page, .52)
      await page.getByRole('button', { name: 'STOP', exact: true }).tap()
      const progress = page.getByRole('slider', { name: 'Playback progress' })
      audio.release()
      await expect(progress).toHaveAttribute('max', String(duration))
      await expect(progress).toHaveValue('0')
      expect((await audio.read()).started).toEqual([])
      await page.getByRole('button', { name: 'Play', exact: true }).tap()
      await expect(page.locator('.deck-led')).toHaveAttribute('data-lit', 'true')
      expect((await audio.read()).started[0]).toBeLessThan(1)
    } finally {
      audio.release()
    }
  })
})
