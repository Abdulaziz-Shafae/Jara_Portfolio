import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type PointerEvent } from 'react'
import gsap from 'gsap'
import { BackToLab } from './BackToLab'
import { VolumeKnob } from './VolumeKnob'
import { getPlayback } from './audio'
import { DjScratch } from './djScratch'
import { time } from './Controls'
import { GlobalPlayer } from './GlobalPlayer'
import { asset, displayTitle, listeningOrder, trackDurations, tracks } from './tracks'
import './dj-vinyl.css'
import './global-vinyl.css'
import { readEffects, TurntableEffects } from './turntableEffects'

const player = getPlayback()
const scratch = new DjScratch()
const knobEffects = new TurntableEffects(readEffects())
const volumeTicks = Array.from({ length: 28 }, (_, index) => -135 + index * 10)
const order = listeningOrder
const releaseDates: Record<string, string> = {
  '48c49.png': '2021-08-16', // Netflix Music distributor metadata: https://www.youtube.com/watch?v=fx2oLCxSlHU
  'c743a.png': '2026-09-17', // Apple catalog lookup, 404 track 1: https://itunes.apple.com/lookup?id=6816414994&entity=song&country=us
  'fc866.png': '2025-07-30', // https://music.apple.com/us/album/dawaran-single/1830001555
  '61f0f.png': '2026-04-01', // https://music.apple.com/us/album/asli-single/1884605920
  'c183f.png': '2025-09-21', // https://music.apple.com/us/album/3arabiya-single/1841217674
  'f2ee7.png': '2020-09-23', // Saudi National Day release: https://www.arabnews.com/art-culture/meet-jara-the-artist-taking-saudi-arabias-rap-scene-by-storm-1776691
}
const basePath = '/poc/dj-vinyl-player'
function currentSection() { return location.pathname.endsWith('/fashion') ? 'fashion' : location.pathname.endsWith('/press') ? 'press' : 'deck' }
const defaultPads = ['KICK', 'SNARE', 'HI-HAT', 'CLAP']
function polar(event: PointerEvent<HTMLElement>) {
  const box = event.currentTarget.getBoundingClientRect()
  const x = event.clientX - box.left - box.width / 2
  const y = event.clientY - box.top - box.height / 2
  return { angle: Math.atan2(y, x), radius: Math.hypot(x, y) / (box.width / 2), x: event.clientX, y: event.clientY, diameter: box.width }
}
function wrap(delta: number) { return Math.atan2(Math.sin(delta), Math.cos(delta)) }

function vinylReflection(surface: HTMLElement, deck: DOMRect, x: number, y: number, width: number, tilt = 0, mix = 1) {
  // The lamp is fixed above and to the left of the platter in deck coordinates.
  const dx = (x - deck.left - deck.width * .18) / deck.width
  const dy = (y - deck.top + deck.width * .18) / deck.width
  const distance = Math.hypot(dx, dy)
  const incidence = Math.atan2(dy, dx)
  const scale = width / (deck.width * .9)
  const center = 43 - Math.tanh(dx * .6) * 13 + tilt * 11
  const spread = 8 + 6 * scale + Math.abs(tilt) * 7 + Math.min(distance, 3) * 2
  const strength = .17 / (1 + distance * .33) * (1 - Math.abs(tilt) * .18)
  const angle = 79 + incidence * 180 / Math.PI * .52 + tilt * 24
  surface.style.setProperty('--vinyl-reflection', `linear-gradient(${angle}deg,
    transparent ${center - spread}%, rgb(226 230 233 / ${strength}) ${center}%,
    transparent ${center + spread}%, transparent ${78 - spread / 2}%,
    rgb(220 226 230 / ${strength * .32}) 80%, transparent ${Math.min(100, 86 + spread / 2)}%)`)
  surface.style.setProperty('--vinyl-reflection-hole', `${40 - 4 * mix}%`)
}

function HardwareButton({ children, ...props }: ComponentProps<'button'>) {
  return <button type="button" {...props}><span className="dj-button-cap">{children}</span></button>
}

function DeckArtwork() {
  const artwork = useRef<SVGSVGElement>(null)
  const [layout, setLayout] = useState({ width: 0, height: 0, gaps: [] as { x: number; y: number; width: number; height: number; rx: number }[] })
  useLayoutEffect(() => {
    const svg = artwork.current!
    const deck = svg.parentElement!
    const controls = [...deck.querySelectorAll('.dj-power,.dj-knob-wrap,.dj-left-actions button,.dj-display,.dj-tempo,.dj-transport button,.dj-pads button')]
    const measure = () => {
      const bounds = svg.getBoundingClientRect()
      const gaps = controls.map(control => {
        const rect = control.getBoundingClientRect()
        const spacing = 3
        return {
          x: rect.left - bounds.left - spacing, y: rect.top - bounds.top - spacing,
          width: rect.width + 2 * spacing, height: rect.height + 2 * spacing,
          rx: control.matches('.dj-power,.dj-knob-wrap') ? rect.width * .4 : 6,
        }
      })
      setLayout({ width: bounds.width, height: bounds.height, gaps })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(deck)
    controls.forEach(control => observer.observe(control))
    measure()
    return () => observer.disconnect()
  }, [])
  const { width, height, gaps } = layout
  const tall = height > width * 1.4
  const source = asset('dj-tattoo-frame.png')
  function group(crop: string, x: number, y: number, size: number, anchor = 'xMinYMin') {
    const [, , w, h] = crop.split(' ').map(Number)
    return <svg x={width * x} y={height * y} width={width * size} height={width * size * h / w}
      viewBox={crop} preserveAspectRatio={anchor + ' meet'} overflow="hidden">
      <image href={source} width="1536" height="1024" />
    </svg>
  }
  return <svg className="dj-printed-art" ref={artwork} aria-hidden="true">
    <defs>
      <mask id="dj-art-hardware-clearance" maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <rect width={width} height={height} fill="white" />
        {gaps.map((gap, index) => <rect key={index} {...gap} fill="black" />)}
      </mask>
    </defs>
    {width > 0 && <g mask="url(#dj-art-hardware-clearance)">
      {tall ? <>
        {group('45 24 1447 194', .01, .004, .98)}
        {group('45 155 325 645', .005, .05, .24)}
        {group('947 38 271 285', .775, .135, .2)}
        {group('1110 346 380 426', .79, .31, .21)}
        {group('49 369 149 437', .005, .29, .14)}
        {group('49 491 148 314', .005, .49, .145)}
        {group('1361 270 130 682', .905, .47, .09)}
        {group('54 731 655 269', .01, .631, .53)}
        {group('807 705 679 291', .46, .723, .53)}
        {group('715 807 90 153', .46, .881, .085)}
        {group('246 929 1138 71', .12, .965, .77)}
      </> : <>
        <image href={source} width={width * 1.035} height={height * 1.035}
          x={-width * .0175} y={-height * .0175} preserveAspectRatio="xMidYMid meet" />
        {group('207 239 158 199', .183, .163, .047)}
        {group('224 442 74 158', .224, .515, .021)}
        {group('1115 342 207 147', .767, .325, .054)}
        {group('715 807 90 153', .494, .962, .014)}
      </>}
    </g>}
  </svg>
}

function TrackMarquee({ title }: { title: string }) {
  const windowRef = useRef<HTMLSpanElement>(null)
  const titleRef = useRef<HTMLSpanElement>(null)
  const [overflow, setOverflow] = useState(0)
  useEffect(() => {
    const viewport = windowRef.current!
    const text = titleRef.current!
    const measure = () => setOverflow(Math.max(0, text.offsetWidth - viewport.clientWidth))
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    observer.observe(text)
    measure()
    return () => observer.disconnect()
  }, [title])
  return <span className="dj-title-window" ref={windowRef}>
    <strong key={title} ref={titleRef} data-marquee={overflow > 1}
      style={{ '--title-travel': `-${overflow}px` } as CSSProperties}>{title}</strong>
  </span>
}

export function DjVinylPage() {
  const [index, setIndex] = useState(() => Math.max(0, tracks.indexOf(player.currentTrack ?? tracks[2])))
  const [power, setPower] = useState(true)
  const [playing, setPlaying] = useState(!player.paused)
  const [volume, setVolume] = useState(player.volume)
  const [position, setPosition] = useState(player.time)
  const [duration, setDuration] = useState(player.duration)
  const [repeat, setRepeat] = useState(false)
  const [info, setInfo] = useState(false)
  const [continuous, setContinuous] = useState(player.continuous)
  const [ejected, setEjected] = useState(false)
  const [picker, setPicker] = useState(false)
  const [tempo, setTempo] = useState(player.playbackRate)
  const [status, setStatus] = useState('')
  const [scratchSource, setScratchSource] = useState('')
  const [section, setSection] = useState(currentSection)
  const [pads, setPads] = useState<string[]>(defaultPads)
  const sampleFiles = useRef<(File | null)[]>([null, null, null, null])
  const sampleBuffers = useRef<(AudioBuffer | null)[]>([null, null, null, null])
  const sampleContext = useRef<AudioContext>(null)
  const padOutput = useRef<DynamicsCompressorNode>(null)
  const wheel = useRef<HTMLDivElement>(null)
  const transferLayer = useRef<HTMLDivElement>(null)
  const transfer = useRef<gsap.core.Timeline>(null)
  const pendingPlayback = useRef<number | null>(null)
  const crateSlots = useRef<(HTMLSpanElement | null)[]>([])
  const [mounted, setMounted] = useState<number | null>(index)
  const [flying, setFlying] = useState<number | null>(null)
  const drag = useRef<{ id: number; zone: 'tap' | 'scratch' | 'seek'; moved: boolean; engaged: boolean; angle: number; x: number; y: number; time: number; at: number; lastSeek: number; wasPlaying: boolean }>(null)
  const releaseId = useRef(0)
  const rotation = useRef(0)
  const speed = useRef(0)
  const lastFrame = useRef(0)
  const current = tracks[index]
  const lcdDuration = ejected ? 0 : duration || trackDurations[index]
  const scratchReady = scratchSource === current.audio

  useEffect(() => {
    document.title = 'JARA — DJ Vinyl Player'
    if (!player.currentTrack) player.load(tracks[2])
    const sync = (event: Event) => {
      setPosition(player.time); setDuration(player.duration); setPlaying(!player.paused)
      setVolume(player.volume)
      if (event.type === 'ended') {
        if (repeat) { player.seek(0); void player.play().catch(() => setStatus('Audio could not start.')) }
        else if (player.continuous && order.indexOf(index) < order.length - 1) select(order[order.indexOf(index) + 1])
      }
    }
    const unsubscribe = player.subscribe(sync)
    let animationFrame = 0
    const frame = (now: number) => {
      const delta = Math.min(50, now - (lastFrame.current || now)); lastFrame.current = now
      const target = power && !player.paused && !drag.current?.engaged ? 200 * player.playbackRate : 0
      speed.current += (target - speed.current) * Math.min(1, delta / 220)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !drag.current?.engaged) rotation.current += speed.current * delta / 1000
      if (wheel.current) wheel.current.style.setProperty('--angle', rotation.current + 'deg')
      animationFrame = requestAnimationFrame(frame)
    }
    animationFrame = requestAnimationFrame(frame)
    return () => { unsubscribe(); cancelAnimationFrame(animationFrame) }
  }, [power, repeat, index])

  useEffect(() => {
    let cancelled = false
    setScratchSource('')
    void scratch.prepare(current.audio).then(() => { if (!cancelled && scratch.ready) { setScratchSource(current.audio); setStatus('') } })
      .catch(() => { if (!cancelled) setStatus('Scratch audio could not be loaded or decoded for this track.') })
    return () => { cancelled = true }
  }, [current.audio])
  useEffect(() => { const back = () => setSection(currentSection()); addEventListener('popstate', back); return () => removeEventListener('popstate', back) }, [])
  function navigate(next: 'deck' | 'fashion' | 'press') {
    history.pushState(null, '', next === 'deck' ? basePath : basePath + '/' + next)
    setSection(next)
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    if (section === 'deck') return
    transfer.current?.kill()
    transfer.current = null
    setMounted(ejected ? null : index)
    setFlying(null)
  }, [section, index, ejected])
  useEffect(() => () => { transfer.current?.kill() }, [])
  useLayoutEffect(() => {
    const platter = wheel.current
    const stage = transferLayer.current?.parentElement
    if (!platter || !stage) return
    function paintRestingRecords() {
      const deck = platter!.getBoundingClientRect()
      vinylReflection(platter!, deck, deck.left + deck.width / 2, deck.top + deck.height / 2, deck.width * .9)
      for (const slot of crateSlots.current) {
        if (!slot) continue
        const rect = slot.getBoundingClientRect()
        vinylReflection(slot, deck, rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width, 0, 0)
      }
    }
    paintRestingRecords()
    const observer = new ResizeObserver(paintRestingRecords)
    observer.observe(stage)
    observer.observe(platter)
    return () => observer.disconnect()
  }, [section])

  useLayoutEffect(() => {
    if (pendingPlayback.current === null || pendingPlayback.current !== mounted || flying !== null) return
    pendingPlayback.current = null
    if (power) playTrack()
  }, [mounted, flying, power])

  function moveRecord(next: number) {
    const layer = transferLayer.current
    const platter = wheel.current
    if (!layer || !platter || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMounted(next)
      return
    }
    const sequence = gsap.timeline({ onComplete: () => { transfer.current = null } })
    transfer.current = sequence
    function flight(track: number, from: Element, to: Element, seconds: number, at: number, ontoDeck: boolean) {
      const path = { progress: 0 }
      const angle = ontoDeck ? 0 : rotation.current
      function paint() {
        const base = layer!.getBoundingClientRect()
        const source = from.getBoundingClientRect()
        const target = to.getBoundingClientRect()
        const deckWidth = platter!.getBoundingClientRect().width * .9
        const mix = path.progress
        const width = gsap.utils.interpolate(from === platter ? deckWidth : source.width, to === platter ? deckWidth : target.width, mix)
        const x = gsap.utils.interpolate(source.left + source.width / 2, target.left + target.width / 2, mix) - base.left
        const y = gsap.utils.interpolate(source.top + source.height / 2, target.top + target.height / 2, mix) - base.top
          - Math.sin(mix * Math.PI) * Math.min(54, deckWidth * .16)
        layer!.style.setProperty('--flight-position', `translate3d(${x - width / 2}px,${y - width / 2}px,0) scale(${width / 332})`)
        layer!.style.setProperty('--flight-angle', `${angle}deg`)
        layer!.style.setProperty('--flight-mix', String(ontoDeck ? mix : 1 - mix))
        const tilt = Math.sin(mix * Math.PI) * (ontoDeck ? .55 : -.55)
        vinylReflection(layer!, platter!.getBoundingClientRect(), x + base.left, y + base.top, width, tilt, ontoDeck ? mix : 1 - mix)
      }
      sequence.call(() => {
        paint()
        setFlying(track)
        setMounted(null)
      }, [], at)
      // POC 01 uses this arc, interpolation, easing, and 0.52/0.57s flight timing.
      sequence.to(path, { progress: 1, duration: seconds, ease: 'power2.inOut', onUpdate: paint }, at)
      sequence.call(() => {
        setFlying(null)
        if (ontoDeck) { rotation.current = 0; setMounted(track) }
      }, [], at + seconds)
    }
    const incoming = crateSlots.current[next]!
    if (mounted !== null) flight(mounted, platter, crateSlots.current[mounted]!, .52, 0, false)
    flight(next, incoming, platter, .57, mounted === null ? 0 : .52, true)
  }

  function select(next: number) {
    if (transfer.current || drag.current) return
    if (next === index && !ejected) {
      if (player.paused) toggle()
      setPicker(false)
      return
    }
    pendingPlayback.current = next
    moveRecord(next)
    releaseId.current++
    player.setScratchMuted(false); scratch.stop(); player.load(tracks[next]); setIndex(next); setPicker(false)
    setEjected(false)
    setPosition(0); setDuration(0); setStatus('')
  }
  function step(direction: number) { select(order[(order.indexOf(index) + direction + order.length) % order.length]) }
  function playTrack() {
    void player.play().catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus('Audio could not start.')
    })
  }
  function toggle() {
    if (!power || transfer.current || pendingPlayback.current !== null) return
    if (ejected) { select(index); return }
    if (player.paused) playTrack()
    else player.pause()
  }
  function changeTempo(rate: number) {
    player.setPlaybackRate(rate)
    setTempo(rate)
  }
  function scrubTrack(fraction: number) {
    if (!power || ejected || transfer.current || drag.current) return
    const length = player.duration
    // Keep the requested position even if the browser is still loading metadata.
    if (length) player.seek(Math.min(length * fraction, Math.max(0, length - .001)))
    else player.seekToGroove(Math.min(fraction, .99999))
    setPosition(length ? player.time : lcdDuration * fraction)
    if (player.paused) toggle()
  }
  const popup = <GlobalPlayer continuous={continuous}
    onContinuous={enabled => { player.setContinuous(enabled); setContinuous(enabled) }}
    onSelect={select}
    controls={{
      track: ejected ? null : current, currentTime: position, duration, volume, playing,
      busy: flying !== null, status: '', onToggle: toggle, onStep: step,
      onEject: () => {
        if (transfer.current) return
        pendingPlayback.current = null
        releaseId.current++
        scratch.stop()
        player.setScratchMuted(false)
        player.load(null)
        setEjected(true)
        setMounted(null)
        setPlaying(false)
        setPosition(0)
        setDuration(0)
      },
      onSeek: value => player.seek(value),
      setVolume: value => { player.setVolume(value); setVolume(value) },
    }} />
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!power || ejected || transfer.current || drag.current || event.button !== 0 || !event.isPrimary) return
    const point = polar(event)
    if (point.radius > 1) return
    const zone = point.radius < .31 ? 'tap' : point.radius >= .85 ? 'seek' : 'scratch'
    event.currentTarget.setPointerCapture(event.pointerId)
    if (zone === 'scratch') void scratch.resume().catch(() => {})
    drag.current = { id: event.pointerId, zone, moved: false, engaged: false, angle: point.angle, x: point.x, y: point.y, time: player.time, at: performance.now(), lastSeek: 0, wasPlaying: !player.paused }
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const point = polar(event), now = performance.now()
    if (!active.moved) {
      if (Math.hypot(point.x - active.x, point.y - active.y) < 5) return
      active.moved = true
      if (active.zone === 'tap') return
      if (active.zone === 'scratch' && (!scratchReady || !scratch.ready)) {
        if (!status) setStatus('Preparing scratch audio for this track…')
        return
      }
      active.engaged = true
      active.time = player.time
      active.wasPlaying = !player.paused
      releaseId.current++
      event.currentTarget.dataset.jogMode = active.zone
      if (active.zone === 'scratch') {
        player.setScratchMuted(true)
        void scratch.start(active.time).catch(() => { player.setScratchMuted(false); setStatus('Scratch audio could not start.') })
      }
    }
    if (!active.engaged) return
    let delta = point.radius > .24 ? wrap(point.angle - active.angle) : 0
    delta = Math.max(-.32, Math.min(.32, delta))
    // Near the left or right side, a horizontal hand motion is radial; keep it useful for scratching.
    if (active.zone === 'scratch' && Math.abs(delta) < .012 && Math.abs(point.x - active.x) > 1) {
      delta = Math.max(-.12, Math.min(.12, (point.x - active.x) / point.diameter * Math.PI))
    }
    if (Math.abs(delta) < .002) return
    active.angle = point.angle; active.x = point.x; active.y = point.y
    rotation.current += delta * 180 / Math.PI
    const secondsPerTurn = active.zone === 'scratch' ? 1.8 : Math.min(30, Math.max(12, player.duration / 6))
    const seconds = delta / (Math.PI * 2) * secondsPerTurn
    active.time = Math.max(0, Math.min(player.duration || Infinity, active.time + seconds))
    if (active.zone === 'scratch' && scratchReady && scratch.ready) {
      const velocity = seconds / Math.max(.008, (now - active.at) / 1000)
      scratch.move(active.time, velocity, player.volume)
    } else if (active.zone === 'seek' && now - active.lastSeek > 45) { player.seek(active.time); active.lastSeek = now }
    active.at = now
    setPosition(active.time)
  }
  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    drag.current = null
    event.currentTarget.dataset.jogMode = 'idle'
    if (!active.engaged) {
      const point = polar(event)
      if (event.type === 'pointerup' && !active.moved && Math.hypot(point.x - active.x, point.y - active.y) < 5) {
        releaseId.current++
        player.setScratchMuted(false)
        toggle()
      }
      return
    }
    const release = ++releaseId.current
    scratch.stop()
    void player.seekAndWait(active.time).then(async () => {
      if (release !== releaseId.current || drag.current) return
      if (active.wasPlaying && player.paused && !player.ended) await player.play().catch(() => setStatus('Audio could not resume.'))
      player.setScratchMuted(false)
      setPosition(player.time)
    })
  }
  async function triggerPad(slot: number) {
    if (player.volume === 0) return
    const file = sampleFiles.current[slot]
    try {
      sampleContext.current ??= new AudioContext()
      await sampleContext.current.resume()
      if (!padOutput.current) {
        padOutput.current = sampleContext.current.createDynamicsCompressor()
        padOutput.current.threshold.value = -6
        padOutput.current.ratio.value = 12
        padOutput.current.attack.value = .002
        const ceiling = sampleContext.current.createWaveShaper()
        ceiling.curve = Float32Array.from({ length: 1025 }, (_, index) => {
          const sample = index / 512 - 1
          return .88 * Math.tanh(sample / .88)
        })
        padOutput.current.connect(ceiling).connect(sampleContext.current.destination)
      }
      if (!file) {
        const context = sampleContext.current, now = context.currentTime
        const gain = context.createGain()
        gain.connect(padOutput.current)
        gain.gain.setValueAtTime(Math.max(.001, Math.sqrt(player.volume) * [1.6, 2.45, 2.8, 2.15][slot]), now)
        gain.gain.exponentialRampToValueAtTime(.001, now + (slot === 0 ? .34 : slot === 1 ? .19 : slot === 2 ? .09 : .23))
        if (slot === 0) {
          const tone = context.createOscillator()
          tone.type = 'sine'; tone.frequency.setValueAtTime(155, now)
          tone.frequency.exponentialRampToValueAtTime(43, now + .22)
          tone.connect(gain); tone.start(now); tone.stop(now + .35)
        } else {
          const length = Math.ceil(context.sampleRate * .28)
          const buffer = context.createBuffer(1, length, context.sampleRate)
          const data = buffer.getChannelData(0)
          for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
          const noise = context.createBufferSource(), filter = context.createBiquadFilter()
          noise.buffer = buffer
          filter.type = slot === 1 ? 'bandpass' : 'highpass'
          filter.frequency.value = slot === 1 ? 1500 : slot === 2 ? 5900 : 2100
          filter.Q.value = slot === 1 ? .45 : .7
          noise.connect(filter).connect(gain); noise.start(now); noise.stop(now + (slot === 2 ? .1 : .24))
          if (slot === 3) {
            const second = context.createGain()
            second.gain.setValueAtTime(0, now)
            second.gain.setValueAtTime(Math.max(.001, player.volume * 1.2), now + .045)
            second.gain.exponentialRampToValueAtTime(.001, now + .18)
            filter.connect(second).connect(padOutput.current)
          }
        }
        return
      }
      sampleBuffers.current[slot] ??= await sampleContext.current.decodeAudioData(await file.arrayBuffer())
      const source = sampleContext.current.createBufferSource(), gain = sampleContext.current.createGain()
      source.buffer = sampleBuffers.current[slot]; gain.gain.value = player.volume
      source.connect(gain).connect(sampleContext.current.destination); source.start()
    } catch { setStatus('This sample could not be decoded.') }
  }
  return <main className="dj-page" data-section={section}><BackToLab />
    <nav className="dj-nav" aria-label="POC 07 pages">{(['deck', 'fashion', 'press'] as const).map(item => <button key={item} aria-current={section === item ? 'page' : undefined} onClick={() => navigate(item)}>{item}</button>)}</nav>
    {section === 'deck' ? <section className="music" aria-labelledby="dj-music-title">
      <div className="section-label"><span>04</span><span>//</span><span>MUSIC</span><hr /></div>
      <header className="title"><h1 id="dj-music-title">MUSIC</h1><p>Produced and creative-directed by Jara.</p></header>
      <div className="stage"><div className="left-column dj-shell">
        <div className="dj-deck" data-power={power}>
        <div className="dj-body" />
        <DeckArtwork />
        <div className="dj-left-bank">
          <div className="dj-power"><HardwareButton className="dj-round dj-power-button" aria-label="Power" aria-pressed={power} onClick={() => { if (power) player.pause(); setPower(!power) }}>
            <svg className="dj-power-glyph" viewBox="0 -1.5 24 24" aria-hidden="true">
              <path d="M12 3v8M7.05 6.05a7 7 0 1 0 9.9 0" fill="none" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
            </svg>
          </HardwareButton><span>POWER</span></div>
          <div className="dj-knob-wrap"><div className="dj-knob-scale">
            <svg className="dj-knob-ticks" viewBox="0 0 100 100" aria-hidden="true">
              {volumeTicks.map(angle => <line key={angle} x1="50" x2="50" y1="1" y2={angle % 30 === 15 || angle % 30 === -15 ? 11 : 7} transform={`rotate(${angle} 50 50)`} />)}
            </svg>
            <VolumeKnob style={{ position: 'relative', width: '100%', height: '100%' }} volume={volume} onChange={value => {
              if (Math.round(player.volume * 27) !== Math.round(value * 27)) {
                knobEffects.unlock()
                knobEffects.hit('volumeKnob')
              }
              player.setVolume(value)
              setVolume(value)
            }} />
          </div><span>VOLUME</span></div>
          <div className="dj-left-actions"><HardwareButton className="dj-button" aria-label="Repeat" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}><b aria-hidden="true">↻</b><span>REPEAT</span></HardwareButton><HardwareButton className="dj-button" aria-label="View" aria-pressed={info} onClick={() => setInfo(!info)}><b aria-hidden="true">◉</b><span>VIEW</span></HardwareButton><HardwareButton className="dj-button dj-restart" aria-label="Restart" onClick={() => player.seek(0)}><b aria-hidden="true">↤</b><span>RESTART</span></HardwareButton></div>
        </div>
        <div className="dj-wheel" ref={wheel} data-scratch-ready={scratchReady} data-jog-mode={drag.current?.engaged ? drag.current.zone : 'idle'} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onLostPointerCapture={pointerUp} aria-label="Jog wheel: tap to play or pause, drag vinyl to scratch, outer rim to seek">
          <div className="dj-rim" />
          <div className="dj-disc" data-mounted={mounted !== null}>
            <div className="dj-grooves" />
            {!info && mounted !== null && <div className="dj-label"><img src={asset(tracks[mounted].artwork)} alt={displayTitle(tracks[mounted]) + ' cover'} /></div>}
          {info && mounted !== null && <div className="dj-label"><div className="dj-lcd" data-long-title={displayTitle(current).length > 13}>
            <div className="dj-lcd-header">
              <strong>{displayTitle(current)}</strong>
              {releaseDates[current.artwork]
                ? <time dateTime={releaseDates[current.artwork]}>{releaseDates[current.artwork]}</time>
                : <small>DATE UNVERIFIED</small>}
            </div>
            <div className="dj-lcd-footer">
              <span>{time(position)} / {time(lcdDuration)}</span>
              <progress aria-label="Playback progress" max={lcdDuration || 1} value={position} />
            </div>
          </div></div>}
          </div>
          {mounted !== null && <div className="dj-record-reflection dj-mounted-reflection" aria-hidden="true" />}
          <div className="dj-spindle" />
        </div>
        <div className="dj-display"><div className="dj-screen"><button className="dj-track-trigger" onClick={() => setPicker(!picker)} aria-expanded={picker} aria-label="Choose track"><img src={asset(current.artwork)} alt="" /><TrackMarquee title={displayTitle(current)} /></button>
          <input className="dj-track-progress" type="range" aria-label="Seek track" aria-valuetext={`${time(position)} of ${time(lcdDuration)}`}
            min="0" max="1" step=".001" value={lcdDuration ? Math.min(1, position / lcdDuration) : 0}
            disabled={!power || ejected}
            style={{ '--played': `${lcdDuration ? Math.min(100, position * 100 / lcdDuration) : 0}%` } as CSSProperties}
            onChange={event => scrubTrack(event.currentTarget.valueAsNumber)}
            onPointerUp={event => { if (player.paused) scrubTrack(event.currentTarget.valueAsNumber) }} />
          <div className="dj-timing">{time(position)} / {time(duration)}</div></div>
          {picker && <div className="dj-picker">{order.map(slot => <button key={slot} onClick={() => select(slot)}><img src={asset(tracks[slot].artwork)} alt="" />{displayTitle(tracks[slot])}</button>)}</div>}</div>
        <div className="dj-tempo">
          <strong>TEMPO</strong>
          <div className="dj-fader" style={{ '--fader-position': (1.5 - tempo) * 100 + '%' } as CSSProperties}>
            <div className="dj-fader-handle" aria-hidden="true" />
            <input aria-label="Tempo" aria-valuetext={Math.round(tempo * 100) + '%'} type="range" min="50" max="150" value={Math.round(tempo * 100)}
              onChange={event => changeTempo(Number(event.currentTarget.value) / 100)} />
          </div>
          <output aria-label="Playback speed">{Math.round(tempo * 100)}%</output>
          <HardwareButton className="dj-button dj-tempo-reset" aria-label="Tempo reset" data-normal={tempo === 1} onClick={() => changeTempo(1)}>
            <i aria-hidden="true" /> RESET
          </HardwareButton>
        </div>
        <div className="dj-transport"><HardwareButton className="dj-button" aria-label="Previous track" onClick={() => step(-1)}>◀Ⅰ</HardwareButton><HardwareButton className="dj-button dj-play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? 'Ⅱ' : '▶'}</HardwareButton><HardwareButton className="dj-button" aria-label="Next track" onClick={() => step(1)}>Ⅰ▶</HardwareButton></div>
        <div className="dj-pads">{pads.map((label, slot) => <div key={slot}><HardwareButton className="dj-pad" aria-label={label} onClick={() => void triggerPad(slot)} onDoubleClick={() => document.getElementById('dj-sample-' + slot)?.click()} onContextMenu={event => { event.preventDefault(); document.getElementById('dj-sample-' + slot)?.click() }} title="Press to play; double click or right click to replace sample"><span>{label}</span></HardwareButton><input id={'dj-sample-' + slot} type="file" accept="audio/*" aria-label={'Load sample for pad ' + (slot + 1)} onChange={event => { const file = event.currentTarget.files?.[0]; if (!file) return; sampleFiles.current[slot] = file; sampleBuffers.current[slot] = null; const next = [...pads]; next[slot] = file.name.replace(/\.[^.]+$/, '').slice(0, 12); setPads(next) }} /></div>)}</div>
      </div>
      <div className="dj-vinyl-dock">{popup}</div>
      </div><section className="crate" aria-label="Record collection">
        <h2>THE CRATE <span>· 06 RECORDS</span></h2>
        <div className="slots">{tracks.map((track, slot) => <button key={track.title} className="slot"
          data-empty={slot === mounted} aria-current={slot === index && !ejected ? 'true' : undefined}
          onClick={() => slot === mounted ? wheel.current?.scrollIntoView({ block: 'center' }) : select(slot)}>
          <span className="slot-circle dj-crate-record" data-flying={slot === flying} ref={node => { crateSlots.current[slot] = node }}>
            {slot !== mounted && slot !== flying && <><img src={asset(track.artwork)} alt="" /><span className="dj-record-reflection" aria-hidden="true" /></>}
          </span>
          <span className="slot-title">{track.title}</span>
        </button>)}</div>
      </section>
      <div className="dj-transfer-layer" ref={transferLayer} aria-hidden="true">
        {flying !== null && <div className="dj-flight">
          <div className="dj-flight-face"><div className="dj-flight-crate" /><div className="dj-flight-vinyl" />
            <img src={asset(tracks[flying].artwork)} alt="" />
          </div>
          <div className="dj-record-reflection" />
        </div>}
      </div></div>
    </section> : <><header className="dj-heading"><h1>{section === 'fashion' ? 'Fashion' : 'Press'}<span>.</span></h1></header>
      <section className="dj-feature"><img src={section === 'fashion' ? '/lab/tattoo-glow.webp' : '/lab/press-magazine.webp'} alt={section === 'fashion' ? 'JARA tattoo artwork' : 'JARA press magazine'} /></section></>}
    {section !== 'deck' && <div className="dj-vinyl-dock dj-vinyl-dock-away">{popup}</div>}
    {status && <p className="dj-status" role="status">{status}</p>}
  </main>
}
