import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { desktop, mobile } from './pages'
import { clamp, createRenderer } from './render'
import { PaperSound } from './sound'
import type { Settings } from './settings'

const mobileQuery = '(width < 900px)'
const motionQuery = '(prefers-reduced-motion: reduce)'
type Turn = { from: number; to: number; started: number; duration: number; gravity: boolean }
type Drag = { id: number; x: number; width: number; lower: number; upper: number; value: number; moved: boolean }
type Actions = {
  go: (index: number) => void
  step: (direction: number) => void
  start: (event: ReactPointerEvent<HTMLButtonElement>, direction: number) => void
  move: (event: ReactPointerEvent<HTMLButtonElement>) => void
  end: (event: ReactPointerEvent<HTMLButtonElement>) => void
  preview: () => void
  skip: () => void
}

export function useMagazine(settings: Settings) {
  const region = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const exit = useRef<HTMLDivElement>(null)
  const settingsRef = useRef(settings)
  const frame = useRef<() => void>(() => {})
  const afterResize = useRef<(() => void) | undefined>(undefined)
  const actions = useRef<Actions | null>(null)
  const [view, setView] = useState(() => ({
    mobile: matchMedia(mobileQuery).matches,
    reduced: matchMedia(motionQuery).matches,
    active: 0,
    moving: false,
  }))

  useEffect(() => {
    settingsRef.current = settings
    frame.current()
  }, [settings])

  useLayoutEffect(() => {
    const sync = afterResize.current
    afterResize.current = undefined
    sync?.()
  })

  useEffect(() => {
    const element = region.current!
    const narrow = matchMedia(mobileQuery)
    const motion = matchMedia(motionQuery)
    const sound = new PaperSound()
    const surface = stage.current!
    const renderer = createRenderer(canvas.current!, surface, requestFrame)
    let isMobile = narrow.matches
    let reduced = motion.matches
    let stops = isMobile ? mobile : desktop
    let last = stops.length - 1
    let position = 0
    let target = 0
    let speed = 0
    let velocity = 0
    let previousFrame = 0
    let recentInput = 0
    let grip = 0
    let raf = 0
    let active = 0
    let moving = false
    let input = false
    let turn: Turn | undefined
    let destination: number | undefined
    let drag: Drag | undefined
    let requested = 0
    let disposed = false
    let programmaticY = -1
    let exiting = false
    let wheelAt = 0
    let readingPage = 1
    let layoutStart = startY()
    let viewportWidth = innerWidth
    let viewportHeight = innerHeight

    function startY() { return element.getBoundingClientRect().top + scrollY }
    function scrollStep() {
      return (isMobile ? 245 : 320) / settingsRef.current.sensitivity
    }
    function setScroll(y: number) {
      programmaticY = Math.round(y)
      window.scrollTo({ top: programmaticY, behavior: 'instant' })
    }
    function alignScroll() {
      if (!reduced && !exiting) setScroll(startY() + position * scrollStep())
    }
    function publish() {
      const next = Math.round(position)
      const busy = Boolean(turn || input || drag || destination !== undefined)
      if (!busy && !stops[next].includes(readingPage)) readingPage = stops[next][0]
      if (next !== active || busy !== moving) {
        active = next
        moving = busy
        setView({ mobile: isMobile, reduced, active, moving })
      }
    }
    function requestFrame() {
      if (!raf && !disposed) raf = requestAnimationFrame(draw)
    }
    function noteInput(value: number) {
      const now = performance.now()
      const elapsed = now - recentInput
      const rate = (value - target) / (clamp(elapsed, 16, 100) / 1000)
      velocity = elapsed > 145 ? clamp(rate, -5, 5) : mixVelocity(rate)
      recentInput = now
      target = value
      requestFrame()
    }
    function mixVelocity(rate: number) {
      if (Math.sign(rate) !== Math.sign(velocity)) return clamp(rate * .7, -5, 5)
      return clamp(velocity * .42 + rate * .58, -5, 5)
    }
    function beginTurn(to: number, now: number, gravity: boolean) {
      const config = settingsRef.current
      const low = Math.floor(Math.min(position, to))
      const isCover = low === 0 || low === last - 1
      const distance = Math.abs(to - position)
      const accelerated = destination !== undefined && Math.abs(destination - position) > 1.02
      let duration = isMobile
        ? (low === 0 ? 1.1 : low % 2 ? .8 : 1) * config.duration / .48
        : config.duration * (accelerated ? .48 : 1)
      if (gravity) {
        const mass = isCover ? config.coverWeight : config.weight
        duration = (isMobile ? .4 : .49) * Math.sqrt(mass / config.gravity) * (.46 + .54 * Math.sqrt(distance)) / (isCover ? config.coverSettle : 1)
        if (isMobile) duration = clamp(duration, .35, .5)
      } else if (isCover && !isMobile) {
        duration /= config.coverSpeed
      } else if (isCover) {
        duration *= .75 / config.coverSpeed
      }
      turn = { from: position, to, started: now, duration: Math.max(.085, duration) * 1000, gravity }
    }
    function settle(now: number) {
      const config = settingsRef.current
      const low = Math.floor(position)
      const portion = position - low
      const momentum = velocity * config.momentum * Math.exp(-(now - recentInput) / 320)
      const projected = portion + clamp(momentum, -.37, .37)
      const to = clamp(low + Number(projected >= config.threshold), 0, last)
      input = false
      beginTurn(to, now, true)
    }
    function draw(now: number) {
      raf = 0
      const dt = previousFrame ? clamp((now - previousFrame) / 1000, .006, .05) : .016
      previousFrame = now
      const before = position
      const config = settingsRef.current

      if (input || drag) {
        const blend = drag ? 1 : 1 - Math.pow(config.smoothing, dt * 60)
        position += (target - position) * blend
        if (!drag && now - recentInput >= config.idle) settle(now)
      }
      if (turn) {
        const t = clamp((now - turn.started) / turn.duration)
        const curve = turn.gravity
          ? (1 - Math.pow(1 - t * t, 2 + config.damping))
          : t * t * (3 - 2 * t)
        position = turn.from + (turn.to - turn.from) * curve
        if (t === 1) {
          position = target = turn.to
          turn = undefined
          grip = 0
          if (config.sound && Math.abs(speed) > .16) sound.play(config.volume, .8, 'settle')
          if (destination === position) destination = undefined
          if (destination === undefined) alignScroll()
        }
      }
      if (!turn && destination !== undefined && destination !== position) {
        const direction = Math.sign(destination - position)
        const next = direction > 0 ? Math.floor(position + .00001) + 1 : Math.ceil(position - .00001) - 1
        beginTurn(next, now, false)
      }
      if (drag?.moved) alignScroll()

      speed = (position - before) / dt
      if (config.sound && Math.abs(speed) > .15) {
        const page = Math.floor(Math.min(position, before))
        sound.play(config.volume, Math.abs(speed), page === 0 || page === last - 1 ? 'cover' : 'paper')
      }
      renderer.paint(stops, isMobile, position, speed, grip, config, now)
      renderer.prefetch(stops, position)
      publish()
      if (turn || input || drag?.moved || destination !== undefined) requestFrame()
      else previousFrame = 0
    }

    function cancel() {
      ++requested
      turn = undefined
      destination = undefined
      input = false
    }
    function onScroll() {
      if (reduced || drag || Math.abs(scrollY - programmaticY) <= 1) return
      programmaticY = -1
      const raw = (scrollY - startY()) / scrollStep()
      if (exiting && raw >= last) return
      exiting = false
      if (raw <= 0 || raw >= last) {
        cancel()
        position = target = clamp(raw, 0, last)
        requestFrame()
        return
      }
      const interrupting = Boolean(turn || destination !== undefined)
      if (interrupting) {
        // Native scroll may still be anchored at the previous stop during a shortcut.
        // Apply the new delta to the page currently on screen.
        const delta = raw - target
        cancel()
        target = position
        const value = clamp(position + clamp(delta, -.55, .55), 0, last)
        setScroll(startY() + value * scrollStep())
        noteInput(value)
      } else noteInput(raw)
      input = true
    }
    function wheel(event: WheelEvent) {
      sound.unlock()
      if ((event.target as HTMLElement).closest('.press-settings') || reduced || drag || event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      const start = startY()
      const step = scrollStep()
      const end = start + last * step
      if (scrollY < start - 1 || scrollY > end + 1) return
      if ((position <= .001 && event.deltaY < 0) || (position >= last - .001 && event.deltaY > 0)) return
      event.preventDefault()
      if (turn || destination !== undefined) {
        cancel()
        target = position
      }
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1
      const now = performance.now()
      const elapsed = now - wheelAt
      wheelAt = now
      const maxDelta = elapsed > 145 ? .32 : clamp(elapsed * .0032, .04, .32)
      const delta = clamp(event.deltaY * unit / step, -maxDelta, maxDelta)
      const value = clamp(clamp(target + delta, position - .42, position + .42), 0, last)
      exiting = false
      input = true
      noteInput(value)
      setScroll(start + value * step)
    }
    function go(index: number) {
      const to = clamp(index, 0, last)
      sound.unlock()
      cancel()
      exiting = false
      target = position
      if (reduced || Math.abs(position - to) < .0001) {
        position = target = to
        alignScroll()
        requestFrame()
        return
      }
      const ticket = requested
      void renderer.preload(stops, position, to).then(() => {
        if (disposed || ticket !== requested) return
        destination = to
        requestFrame()
      })
    }
    function step(direction: number) {
      const base = destination ?? turn?.to ?? Math.round(position)
      go(base + direction)
    }
    function resizeMode() {
      if (innerWidth === viewportWidth && innerHeight === viewportHeight &&
          narrow.matches === isMobile && motion.matches === reduced) return
      viewportWidth = innerWidth
      viewportHeight = innerHeight
      const nearest = stops[Math.round(position)]
      readingPage = nearest.includes(readingPage) ? readingPage : nearest[0]
      const offset = scrollY - layoutStart
      layoutStart = startY()
      const travel = reduced ? 0 : last * scrollStep()
      const wasInRegion = offset >= -1 && offset <= travel + 1
      cancel()
      drag = undefined
      isMobile = narrow.matches
      reduced = motion.matches
      stops = isMobile ? mobile : desktop
      last = stops.length - 1
      position = target = Math.max(0, stops.findIndex(pages => pages.includes(readingPage)))
      grip = speed = velocity = 0
      active = position
      moving = false
      setView({ mobile: isMobile, reduced, active, moving })
      afterResize.current = () => {
        if (wasInRegion) setScroll(startY() + (reduced ? 0 : position * scrollStep()))
        else if (offset > travel) setScroll(startY() + (reduced ? 0 : last * scrollStep()) + offset - travel)
      }
      requestFrame()
    }
    function start(event: ReactPointerEvent<HTMLButtonElement>, direction: number) {
      if (!event.isPrimary || event.button !== 0) return
      sound.unlock()
      const base = Math.round(position)
      const adjacent = clamp(base + direction, 0, last)
      if (adjacent === base || reduced) return
      cancel()
      event.currentTarget.setPointerCapture(event.pointerId)
      const rect = surface.getBoundingClientRect()
      const width = Math.min((rect.width - (isMobile ? 25 : 44)) / (isMobile ? 1 : 2), (rect.height - 23) * 440 / 590, 440)
      const lower = Number.isInteger(position) ? Math.min(base, adjacent) : Math.floor(position)
      drag = { id: event.pointerId, x: event.clientX, width, lower, upper: lower + 1, value: position, moved: false }
      grip = clamp((event.clientY - rect.top) / rect.height * 2 - 1, -1, 1)
      velocity = 0
      target = position
    }
    function move(event: ReactPointerEvent<HTMLButtonElement>) {
      if (!drag || drag.id !== event.pointerId) return
      const dx = drag.x - event.clientX
      if (Math.abs(dx) < 5 && !drag.moved) return
      drag.moved = true
      event.currentTarget.dataset.dragged = 'true'
      noteInput(clamp(drag.value + dx / (drag.width * .97), drag.lower, drag.upper))
    }
    function end(event: ReactPointerEvent<HTMLButtonElement>) {
      if (!drag || drag.id !== event.pointerId) return
      const { moved, value } = drag
      drag = undefined
      if (!moved) {
        grip = 0
        if (!Number.isInteger(position)) go(Math.round(position))
        return
      }
      event.currentTarget.dataset.dragged = 'true'
      position = target
      if (event.type === 'pointercancel') beginTurn(Math.round(value), performance.now(), true)
      else settle(performance.now())
      requestFrame()
    }
    actions.current = {
      go, step, start, move, end,
      preview: () => {
        sound.unlock()
        if (settingsRef.current.sound) sound.play(settingsRef.current.volume, 2.7, 'paper')
      },
      skip: () => {
        cancel()
        drag = undefined
        exiting = true
        if (!reduced) position = target = last
        exit.current?.focus({ preventScroll: true })
        exit.current?.scrollIntoView({ behavior: 'instant' })
        requestFrame()
      },
    }
    frame.current = () => {
      if (!reduced && !drag && !input && !turn && scrollY >= startY() - 1 && element.getBoundingClientRect().bottom >= innerHeight - 1) alignScroll()
      requestFrame()
    }
    const observer = new ResizeObserver(requestFrame)
    observer.observe(canvas.current!)
    narrow.addEventListener('change', resizeMode)
    motion.addEventListener('change', resizeMode)
    window.addEventListener('resize', resizeMode)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('wheel', wheel, { passive: false })
    element.addEventListener('pointerdown', unlock, { passive: true })
    element.addEventListener('keydown', unlock)
    function unlock() { if (settingsRef.current.sound) sound.unlock() }
    onScroll()
    requestFrame()
    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      observer.disconnect()
      narrow.removeEventListener('change', resizeMode)
      motion.removeEventListener('change', resizeMode)
      window.removeEventListener('resize', resizeMode)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('wheel', wheel)
      element.removeEventListener('pointerdown', unlock)
      element.removeEventListener('keydown', unlock)
      sound.dispose()
    }
  }, [])
  return { region, stage, canvas, exit, actions, view, stops: view.mobile ? mobile : desktop }
}
