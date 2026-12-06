import { expect, test } from '@playwright/test'

test('carries one playing record between the turntable and internal routes', async ({ page, hasTouch }, info) => {
  test.setTimeout(85000)
  await page.addInitScript(() => {
    const elements: HTMLAudioElement[] = []
    window.Audio = new Proxy(window.Audio, {
      construct(target, args) {
        const audio = Reflect.construct(target, args) as HTMLAudioElement
        elements.push(audio)
        return audio
      },
    })
    Object.assign(window, { elements })
  })
  const media = () => page.evaluate(() => {
    const elements = (window as Window & { elements?: HTMLAudioElement[] }).elements!
    const [audio] = elements
    return { count: elements.length, time: audio.currentTime, paused: audio.paused, duration: audio.duration }
  })
  const route = '/poc/global-vinyl-player'
  await page.goto(route)
  const dock = page.locator('.global-player-dock')
  const mini = page.getByRole('button', { name: 'Open Now Playing' })
  const mode = page.locator('.music')
  const volume = page.getByRole('slider', { name: 'Volume', exact: true })
  const progress = page.getByRole('slider', { name: 'Playback progress' })
  const continuous = page.getByRole('checkbox', { name: 'Continuous Playback' })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  const pause = page.getByRole('button', { name: 'Pause', exact: true })
  const tracks = page.getByRole('list', { name: 'Available tracks' })
  const scrollToPanel = () => dock.evaluate(element => element.scrollIntoView({ block: 'center' }))
  const scrollToPress = () => page.locator('#press').evaluate(element => element.scrollIntoView())
  await expect(mini).toBeVisible()
  expect((await media()).paused).toBe(true)
  await page.getByRole('link', { name: 'Explore the records' }).click()
  await expect(page).toHaveURL(route + '/music')
  await scrollToPanel()
  await expect(dock).toHaveAttribute('data-presentation', 'inline')
  await expect(continuous).not.toBeChecked()
  if (hasTouch) await play.tap()
  else await play.click()
  await expect(mode).toHaveAttribute('data-mode', 'playing')
  await expect.poll(async () => (await media()).time).toBeGreaterThan(0.3)
  const initial = await media()
  await scrollToPress()
  await expect(dock).toHaveAttribute('data-presentation', 'mini')
  const rotation = dock.locator('.global-vinyl-face')
  await expect(rotation).toHaveCSS('animation-play-state', 'running')
  const transform = await rotation.evaluate(el => getComputedStyle(el).transform)
  await expect.poll(() => rotation.evaluate(el => getComputedStyle(el).transform)).not.toBe(transform)
  await expect.poll(async () => (await media()).time).toBeGreaterThan(initial.time + 0.3)
  const size = info.project.name === 'desktop' ? 76 : 60
  await expect(mini).toHaveCSS('width', size + 'px')
  await mini.click()
  await expect(dock).toHaveAttribute('data-presentation', 'expanded')
  await expect(pause).toBeVisible()
  await pause.click()
  await expect(rotation).toHaveCSS('animation-play-state', 'paused')
  await progress.fill('8')
  await expect.poll(async () => (await media()).time).toBeCloseTo(8, 0)
  await volume.fill('37')
  await expect(page.getByRole('slider', { name: 'Volume knob' })).toHaveValue('37')
  await play.click()
  await page.getByRole('button', { name: 'DAWARAN', exact: true }).click()
  await expect(tracks.getByRole('button')).toHaveCount(6)
  await expect(tracks.getByRole('button', { name: 'Play LOWKEY' })).toContainText('2:40')
  await tracks.getByRole('button', { name: 'Play LOWKEY' }).click()
  await expect(mode).toHaveAttribute('data-mode', 'playing')
  await expect(tracks.getByRole('button', { name: 'Play LOWKEY' })).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('[data-track=Lowkey]')).toHaveAttribute('data-position', 'deck')
  await expect(rotation.locator('img')).toHaveAttribute('src', '/music/c743a.png')
  const mediaMetadata = await page.evaluate(() => {
    const metadata = navigator.mediaSession?.metadata
    return metadata && { title: metadata.title, artist: metadata.artist, artwork: metadata.artwork[0]?.src }
  })
  if (mediaMetadata) {
    expect(mediaMetadata).toMatchObject({ title: 'LOWKEY', artist: 'JARA', artwork: expect.stringMatching(/\/music\/c743a\.png$/) })
  }
  await expect.poll(async () => (await media()).time).toBeGreaterThan(0.3)
  const beforeRepeat = (await media()).time
  await tracks.getByRole('button', { name: 'Play LOWKEY' }).click()
  expect((await media()).time).toBeGreaterThanOrEqual(beforeRepeat)
  const trackTitle = page.getByRole('button', { name: 'LOWKEY', exact: true })
  await trackTitle.click()
  await expect(tracks).toHaveCount(0)
  await expect(pause).toBeVisible()
  await expect(volume).toHaveValue('37')
  await expect.poll(async () => (await media()).time).toBeGreaterThan(beforeRepeat + 0.2)
  await trackTitle.click()
  await expect(tracks.getByRole('button', { name: 'Play LOWKEY' })).toHaveAttribute('aria-current', 'true')
  await page.getByRole('button', { name: 'Minimize Now Playing' }).click()
  await mini.click()
  await page.keyboard.press('Escape')
  await expect(mini).toBeFocused()
  await mini.click()
  await page.getByRole('heading', { name: 'PRESS.' }).click()
  await expect(dock).toHaveAttribute('data-presentation', 'mini')
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('link', { name: 'fashion' }).click()
  await expect(page).toHaveURL(route + '/fashion')
  expect(await media()).toMatchObject({ count: 1, paused: false })
  await page.goBack()
  await expect(page).toHaveURL(route + '/music')
  await scrollToPanel()
  await expect(dock).toHaveAttribute('data-presentation', 'inline')
  await expect(pause).toBeVisible()
  await page.getByRole('button', { name: 'LOWKEY on turntable' }).scrollIntoViewIfNeeded()
  const finishTrack = async () => {
    await expect.poll(async () => (await media()).duration).toBeGreaterThan(0)
    await progress.fill(String((await media()).duration - 0.35))
  }
  await finishTrack()
  await expect(mode).toHaveAttribute('data-mode', 'completed')
  await expect(page.locator('[data-track=Lowkey]')).toHaveAttribute('data-position', 'deck')
  expect((await media()).time).toBeCloseTo((await media()).duration, 0)
  await continuous.check()
  await play.click()
  await expect(mode).toHaveAttribute('data-mode', 'playing')
  await finishTrack()
  await expect(page.locator('[data-track="AlRawabi Anthem Remix"]')).toHaveAttribute('data-position', 'deck')
  await expect(mode).toHaveAttribute('data-mode', 'playing')
  await page.getByRole('button', { name: 'Play ASLI' }).click()
  await expect(page.locator('[data-track=Asil]')).toHaveAttribute('data-position', 'deck')
  await expect(mode).toHaveAttribute('data-mode', 'playing')
  await finishTrack()
  await expect(mode).toHaveAttribute('data-mode', 'completed')
  await expect(page.locator('[data-track=Asil]')).toHaveAttribute('data-position', 'deck')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width)
  expect((await media()).count).toBe(1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await scrollToPress()
  await expect(mini).toBeVisible()
  await expect(rotation).toHaveCSS('animation-name', 'none')
  await page.reload()
  await scrollToPanel()
  await expect(continuous).toBeChecked()
  expect((await media()).paused).toBe(true)
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('link', { name: '← Back to Lab' }).click()
  await expect(page.getByRole('heading', { name: 'Interactive Lab.' })).toBeVisible()
})

test('track list reverses smoothly and restores the compact panel in both presentations', async ({ page }) => {
  await page.goto('/poc/global-vinyl-player/music')
  const dock = page.locator('.global-player-dock')
  const panel = dock.locator('.panel')
  const trackList = page.getByRole('list', { name: 'Available tracks' })
  await expect(panel.locator('.track-list-trigger')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await dock.evaluate(element => element.scrollIntoView({ block: 'center' }))

  for (const presentation of ['expanded']) {
    if (presentation === 'expanded') {
      await page.locator('#press').evaluate(element => element.scrollIntoView())
      await page.getByRole('button', { name: 'Open Now Playing' }).click()
    }
    await expect(dock).toHaveAttribute('data-presentation', presentation)
    const measurements = await panel.evaluate(async element => {
      const toggle = element.querySelector<HTMLButtonElement>('.track-list-trigger')!
      const disclosure = element.querySelector<HTMLElement>('.global-track-disclosure')!
      const bounds = () => {
        const { height, bottom, right } = element.getBoundingClientRect()
        return { height, bottom, right }
      }
      const sampleDuringTransition = (toggleAfterMs: number) => new Promise<ReturnType<typeof bounds>>(resolve => {
        const start = performance.now()
        function sample(now: number) {
          if (now - start >= toggleAfterMs) resolve(bounds())
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      const settle = async () => {
        await new Promise(requestAnimationFrame)
        disclosure.getBoundingClientRect()
        await Promise.all(disclosure.getAnimations({ subtree: true }).map(animation => animation.finished))
        return bounds()
      }
      const compact = bounds()
      toggle.click()
      const opening = await sampleDuringTransition(110)
      toggle.click()
      const atReverse = bounds()
      const afterReverse = await sampleDuringTransition(70)
      toggle.click()
      const open = await settle()
      toggle.click()
      const closing = await sampleDuringTransition(130)
      const closed = await settle()
      return { compact, opening, atReverse, afterReverse, open, closing, closed }
    })
    const { compact, opening, atReverse, afterReverse, open, closing, closed } = measurements
    expect(open.height).toBeGreaterThan(compact.height + 100)
    expect(opening.height).toBeGreaterThan(compact.height)
    expect(opening.height).toBeLessThan(open.height)
    expect(atReverse.height).toBeCloseTo(opening.height, 0)
    expect(afterReverse.height).toBeLessThan(atReverse.height)
    expect(closing.height).toBeLessThan(open.height)
    expect(closing.height).toBeGreaterThan(compact.height)
    expect(closed.height).toBeCloseTo(compact.height, 1)
    await expect(panel.locator('.global-track-disclosure')).toHaveCSS('height', '0px')
    if (presentation === 'expanded') {
      for (const rect of Object.values(measurements)) {
        expect(rect.bottom).toBeCloseTo(compact.bottom, 1)
        expect(rect.right).toBeCloseTo(compact.right, 1)
      }
    }
    await expect(trackList).toHaveCount(0)
    await expect(panel.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  }
})

test('popup reopens compact after every dismissal', async ({ page }) => {
  await page.goto('/poc/global-vinyl-player')
  const dock = page.locator('.global-player-dock')
  const mini = page.getByRole('button', { name: 'Open Now Playing' })
  const list = page.getByRole('list', { name: 'Available tracks' })
  for (const dismiss of ['minimize', 'outside', 'escape', 'return']) {
    await mini.click()
    const title = page.locator('.track-list-trigger')
    await expect(title).toBeVisible()
    await expect(title.locator('svg')).toHaveCSS('width', '20px')
    await expect(title).toHaveAttribute('aria-expanded', 'false')
    await title.click()
    await expect(list).toBeVisible()
    if (dismiss === 'minimize') await page.getByRole('button', { name: 'Minimize Now Playing' }).click()
    if (dismiss === 'outside') await page.locator('.global-hero h1').click()
    if (dismiss === 'escape') await page.keyboard.press('Escape')
    if (dismiss === 'return') await dock.evaluate(element => element.scrollIntoView({ block: 'center' }))
    await expect(dock).not.toHaveAttribute('data-presentation', 'expanded')
    await expect(list).toHaveCount(0)
    if (dismiss === 'return') await page.evaluate(() => scrollTo(0, 0))
  }
})
