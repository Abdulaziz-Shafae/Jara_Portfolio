import { expect, test, type Page } from '@playwright/test'

// Short real PCM audio makes the AudioWorklet path deterministic in preview tests.
function wav() {
  const sampleRate = 24000, seconds = 8, samples = sampleRate * seconds
  const bytes = Buffer.alloc(44 + samples * 2)
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(sampleRate, 24); bytes.writeUInt32LE(sampleRate * 2, 28)
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36)
  bytes.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i++) bytes.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 330 / sampleRate) * 9000), 44 + i * 2)
  return bytes
}

async function arc(page: Page, radius: number, from: number, to: number, touch: boolean) {
  await page.locator('.dj-wheel').scrollIntoViewIfNeeded()
  const box = (await page.locator('.dj-wheel').boundingBox())!
  const x = (angle: number) => box.x + box.width / 2 + Math.cos(angle) * box.width / 2 * radius
  const y = (angle: number) => box.y + box.height / 2 + Math.sin(angle) * box.height / 2 * radius
  if (touch) {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x(from), y: y(from), id: 1 }] })
    for (let i = 1; i <= 12; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x(from + (to - from) * i / 12), y: y(from + (to - from) * i / 12), id: 1 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
  } else {
    await page.mouse.move(x(from), y(from)); await page.mouse.down()
    for (let i = 1; i <= 12; i++) await page.mouse.move(x(from + (to - from) * i / 12), y(from + (to - from) * i / 12))
    await page.mouse.up()
  }
}

test('rim seeks precisely and vinyl scratches the decoded track in both directions', async ({ page, hasTouch }) => {
  await page.route(/\.mp3(?:\?|$)/, route => route.request().resourceType() === 'fetch'
    ? route.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: wav() })
    : route.continue())
  await page.goto('/poc/dj-vinyl-player')
  await expect(page.locator('.dj-wheel')).toHaveAttribute('data-scratch-ready', 'true')
  await expect.poll(() => page.locator('.dj-timing').innerText()).toContain('2:30')
  await arc(page, .93, -Math.PI / 2, -Math.PI / 2 + 1.2, hasTouch)
  await expect.poll(() => page.locator('.dj-timing').innerText()).toContain('0:04')
  await arc(page, .6, Math.PI / 2, -Math.PI / 2, hasTouch)
  await expect.poll(() => page.locator('.dj-timing').innerText()).toContain('0:03')
  await arc(page, .6, -Math.PI / 2, Math.PI / 2, hasTouch)
  await expect.poll(() => page.locator('.dj-timing').innerText()).toContain('0:04')
  await expect(page.locator('.dj-wheel')).toHaveAttribute('data-jog-mode', 'idle')
})
