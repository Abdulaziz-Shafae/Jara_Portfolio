import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { BackToLab } from './BackToLab'
import { VolumeKnob } from './VolumeKnob'
import { getPlayback } from './audio'
import { DjScratch } from './djScratch'
import { time } from './Controls'
import { asset, displayTitle, listeningOrder, tracks } from './tracks'
import './dj-vinyl.css'

const player = getPlayback()
const scratch = new DjScratch()
const order = listeningOrder
const basePath = '/poc/dj-vinyl-player'
function currentSection() { return location.pathname.endsWith('/fashion') ? 'fashion' : location.pathname.endsWith('/press') ? 'press' : 'deck' }
const defaultPads = ['KICK', 'SNARE', 'HAT', 'FX']
function angle(event: PointerEvent<HTMLElement>) {
  const box = event.currentTarget.getBoundingClientRect()
  return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2)
}
function wrap(delta: number) { return Math.atan2(Math.sin(delta), Math.cos(delta)) }

export function DjVinylPage() {
  const [index, setIndex] = useState(() => Math.max(0, tracks.indexOf(player.currentTrack ?? tracks[2])))
  const [power, setPower] = useState(true)
  const [playing, setPlaying] = useState(!player.paused)
  const [volume, setVolume] = useState(player.volume)
  const [position, setPosition] = useState(player.time)
  const [duration, setDuration] = useState(player.duration)
  const [repeat, setRepeat] = useState(false)
  const [info, setInfo] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [picker, setPicker] = useState(false)
  const [tempo, setTempo] = useState(player.playbackRate)
  const [status, setStatus] = useState('')
  const [section, setSection] = useState(currentSection)
  const [pads, setPads] = useState<string[]>(defaultPads)
  const sampleFiles = useRef<(File | null)[]>([null, null, null, null])
  const sampleBuffers = useRef<(AudioBuffer | null)[]>([null, null, null, null])
  const sampleContext = useRef<AudioContext>(null)
  const wheel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; zone: 'scratch' | 'seek'; angle: number; time: number; at: number; wasPlaying: boolean }>(null)
  const rotation = useRef(0)
  const speed = useRef(0)
  const lastFrame = useRef(0)
  const current = tracks[index]

  useEffect(() => {
    document.title = 'JARA — DJ Vinyl Player'
    if (!player.currentTrack) player.load(tracks[2])
    const sync = (event: Event) => {
      setPosition(player.time); setDuration(player.duration); setPlaying(!player.paused)
      setVolume(player.volume)
      if (event.type === 'ended') {
        if (repeat) { player.seek(0); void player.play().catch(() => setStatus('Audio could not start.')) }
      }
    }
    const unsubscribe = player.subscribe(sync)
    let animationFrame = 0
    const frame = (now: number) => {
      const delta = Math.min(50, now - (lastFrame.current || now)); lastFrame.current = now
      const target = power && !player.paused && !drag.current ? 200 * player.playbackRate : 0
      speed.current += (target - speed.current) * Math.min(1, delta / 220)
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !drag.current) rotation.current += speed.current * delta / 1000
      if (wheel.current) wheel.current.style.setProperty('--angle', rotation.current + 'deg')
      animationFrame = requestAnimationFrame(frame)
    }
    animationFrame = requestAnimationFrame(frame)
    return () => { unsubscribe(); cancelAnimationFrame(animationFrame) }
  }, [power, repeat])

  useEffect(() => { void scratch.prepare(current.audio).catch(() => setStatus('Scratch needs CORS access to the original audio source.')) }, [current.audio])
  useEffect(() => { const back = () => setSection(currentSection()); addEventListener('popstate', back); return () => removeEventListener('popstate', back) }, [])
  function navigate(next: 'deck' | 'fashion' | 'press') {
    history.pushState(null, '', next === 'deck' ? basePath : basePath + '/' + next)
    setSection(next)
    window.scrollTo(0, 0)
  }

  function select(next: number) {
    player.setScratchMuted(false); scratch.stop(); player.load(tracks[next]); setIndex(next); setPicker(false)
    setPosition(0); setDuration(0); setStatus('')
    if (power) void player.play().catch(() => setStatus('Audio could not start.'))
  }
  function step(direction: number) { select(order[(order.indexOf(index) + direction + order.length) % order.length]) }
  function toggle() {
    if (!power) return
    if (player.paused) void player.play().catch(() => setStatus('Audio could not start.'))
    else player.pause()
  }
  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!power || event.button !== 0 || !event.isPrimary) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const radius = Math.hypot(event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2) / (bounds.width / 2)
    if (radius < .3) return
    const zone = radius > .85 ? 'seek' : 'scratch'
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, zone, angle: angle(event), time: player.time, at: performance.now(), wasPlaying: !player.paused }
    if (zone === 'scratch') {
      if (scratch.ready) { player.setScratchMuted(true); void scratch.start(player.time, player.volume).catch(() => { player.setScratchMuted(false); setStatus('Scratch audio could not start.') }) }
      else setStatus('Scratch audio is still loading or the source blocks CORS.')
    }
  }
  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const next = angle(event), delta = wrap(next - active.angle), now = performance.now()
    active.angle = next
    rotation.current += delta * 180 / Math.PI
    // One revolution spans 1.8 seconds, matching 33⅓ RPM.
    active.time = Math.max(0, Math.min(player.duration || Infinity, active.time + delta / (Math.PI * 2) * 1.8))
    if (active.zone === 'scratch' && scratch.ready) {
      const rate = Math.max(-4, Math.min(4, delta / (Math.PI * 2) * 1.8 / Math.max(.008, (now - active.at) / 1000)))
      scratch.move(active.time, rate, player.volume)
    } else if (active.zone === 'seek') player.seek(active.time)
    active.at = now
    setPosition(active.time)
  }
  function pointerUp(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    drag.current = null
    scratch.stop(); player.setScratchMuted(false)
    player.seek(active.time)
    setPosition(player.time)
  }
  async function triggerPad(slot: number) {
    const file = sampleFiles.current[slot]
    if (!file) { document.getElementById('dj-sample-' + slot)?.click(); return }
    try {
      sampleContext.current ??= new AudioContext()
      await sampleContext.current.resume()
      sampleBuffers.current[slot] ??= await sampleContext.current.decodeAudioData(await file.arrayBuffer())
      const source = sampleContext.current.createBufferSource(), gain = sampleContext.current.createGain()
      source.buffer = sampleBuffers.current[slot]; gain.gain.value = player.volume
      source.connect(gain).connect(sampleContext.current.destination); source.start()
    } catch { setStatus('This sample could not be decoded.') }
  }
  return <main className="dj-page"><BackToLab />
    <nav className="dj-nav" aria-label="POC 07 pages">{(['deck', 'fashion', 'press'] as const).map(item => <button key={item} aria-current={section === item ? 'page' : undefined} onClick={() => navigate(item)}>{item}</button>)}</nav>
    <header className="dj-heading"><span>JARA INTERACTIVE LAB / 07</span><h1>{section === 'deck' ? 'DJ Vinyl Player' : section === 'fashion' ? 'Fashion' : 'Press'}<span>.</span></h1><p>{section === 'deck' ? 'One deck. Your music, in your hands.' : 'Keep the record playing as you explore.'}</p></header>
    {section === 'deck' ? <div className="dj-shell" data-expanded={expanded}>
      <div className="dj-deck" data-power={power}>
        <div className="dj-body" /><img className="dj-tattoos" src={asset('f9716.png')} alt="" />
        <div className="dj-display"><button className="dj-track-trigger" onClick={() => setPicker(!picker)} aria-expanded={picker} aria-label="Choose track"><img src={asset(current.artwork)} alt="" /><strong>{displayTitle(current)}</strong></button><div className="dj-timing">{time(position)} / {time(duration)}</div><div className="dj-progress"><i style={{ width: (duration ? position / duration * 100 : 0) + '%' }} /></div>
          {picker && <div className="dj-picker">{order.map(slot => <button key={slot} onClick={() => select(slot)}><img src={asset(tracks[slot].artwork)} alt="" />{displayTitle(tracks[slot])}</button>)}</div>}</div>
        <div className="dj-wheel" ref={wheel} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} aria-label="Jog wheel: drag vinyl to scratch, outer rim to seek">
          <div className="dj-rim" /><div className="dj-disc"><div className="dj-grooves" /><div className="dj-label">{info ? <div className="dj-label-info"><strong>{displayTitle(current)}</strong><span>{time(position)} / {time(duration)}</span></div> : <img src={asset(current.artwork)} alt={displayTitle(current) + ' cover'} />}</div><div className="dj-spindle" /></div></div>
        <div className="dj-controls"><div className="dj-power"><button className="dj-button" aria-label="Power" aria-pressed={power} onClick={() => { if (power) player.pause(); setPower(!power) }}>POWER</button><i data-on={power} /></div>
          <div className="dj-knob-wrap"><VolumeKnob style={{ position: 'relative', width: 58, height: 58 }} volume={volume} onChange={value => { player.setVolume(value); setVolume(value) }} /><span>VOLUME</span></div>
          <div className="dj-action-grid"><button className="dj-button" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}>REPEAT</button><button className="dj-button" aria-pressed={info} onClick={() => setInfo(!info)}>VIEW</button><button className="dj-button" onClick={() => player.seek(0)}>RESTART</button><button className="dj-button" onClick={() => step(-1)}>PREVIOUS</button><button className="dj-button dj-play" onClick={toggle}>{playing ? 'PAUSE' : 'PLAY'}</button><button className="dj-button" onClick={() => step(1)}>NEXT</button></div>
          <label className="dj-tempo">TEMPO <span>{Math.round(tempo * 100)}%</span><input type="range" min="50" max="150" value={Math.round(tempo * 100)} onChange={e => { const rate = Number(e.currentTarget.value) / 100; player.setPlaybackRate(rate); setTempo(rate) }} /></label>
          <div className="dj-pads">{pads.map((label, slot) => <div key={slot}><button className="dj-pad" onClick={() => void triggerPad(slot)} onDoubleClick={() => document.getElementById('dj-sample-' + slot)?.click()} onContextMenu={event => { event.preventDefault(); document.getElementById('dj-sample-' + slot)?.click() }} title="Press to play; double click or right click to replace sample">{label}</button><input id={'dj-sample-' + slot} type="file" accept="audio/*" aria-label={'Load sample for pad ' + (slot + 1)} onChange={event => { const file = event.currentTarget.files?.[0]; if (!file) return; sampleFiles.current[slot] = file; sampleBuffers.current[slot] = null; const next = [...pads]; next[slot] = file.name.replace(/\.[^.]+$/, '').slice(0, 12); setPads(next) }} /></div>)}</div>
        </div>
      </div>
      <button className="dj-minimize" onClick={() => setExpanded(false)}>Minimize controller ↓</button>
    </div> : <section className="dj-feature"><img src={section === 'fashion' ? '/lab/tattoo-glow.webp' : '/lab/press-magazine.webp'} alt={section === 'fashion' ? 'JARA tattoo artwork' : 'JARA press magazine'} /></section>}
    <aside className="dj-mini"><img src={asset(current.artwork)} alt="" /><div><strong>{displayTitle(current)}</strong><div className="dj-mini-progress"><i style={{ width: (duration ? position / duration * 100 : 0) + '%' }} /></div></div><button aria-label="Previous track" onClick={() => step(-1)}>⏮</button><button aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? 'Ⅱ' : '▶'}</button><button aria-label="Next track" onClick={() => step(1)}>⏭</button><button aria-label="Expand controller" onClick={() => { if (section !== 'deck') navigate('deck'); setExpanded(true) }}>⤢</button></aside>
    {status && <p className="dj-status" role="status">{status}</p>}
  </main>
}
