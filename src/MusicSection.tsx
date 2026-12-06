import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { BackToLab } from './BackToLab'
import { getPlayback } from './audio'
import { Controls, type ControlsProps } from './Controls'
import { GlobalPlayer } from './GlobalPlayer'
import { grooveAngle, restAngle, Turntable } from './Turntable'
import { asset, displayTitle, listeningOrder, tracks } from './tracks'
import { readEffects, saveEffects, TurntableEffects } from './turntableEffects'
import { VinylEffectsSettings } from './VinylEffectsSettings'

const config = { rpm: 100 / 3, returnTime: 0.52, loadTime: 0.57, ease: 'power2.inOut' }
const firstTrack = 2
type Mode = 'idle' | 'playing' | 'paused' | 'completed' | 'parked' | 'stopped' | 'switching' | 'ejected'
type Point = { x: number; y: number; width: number }
type Flight = { track: number; from: number; to: number; progress: number }
const deckPosition = -1

const crateGrooves = [
  ['62fe2.svg', 29.724],
  ['78f93.svg', 28.474],
  ['ca30d.svg', 27.226],
  ['807f5.svg', 25.974],
  ['2640c.svg', 24.725],
  ['f5bff.svg', 23.477],
  ['fbfa0.svg', 22.225],
  ['4eaae.svg', 20.974],
  ['8d464.svg', 19.724],
  ['6440c.svg', 18.475],
  ['811b3.svg', 17.227],
  ['634aa.svg', 15.973],
  ['d756f.svg', 14.727],
  ['03799.svg', 13.475],
  ['e3779.svg', 12.223],
  ['d8a01.svg', 10.979],
  ['0f208.svg', 9.728],
  ['52b4a.svg', 8.478],
  ['b9fe9.svg', 7.228],
  ['bd891.svg', 5.979],
  ['f2e6a.svg', 4.721],
  ['d0e43.svg', 3.473],
  ['26853.svg', 2.224],
  ['f2475.svg', 23.75],
  ['ff26b.svg', 14.252],
  ['230dc.svg', 2.152],
  ['afa6f.svg', -0.005],
] as const

function RecordFace({ index }: { index: number }) {
  return <div className="record-face">
    <div className="crate-face">
      <img src={asset('29026.svg')} alt="" style={{ inset: 0, width: '100%' }} />
      {crateGrooves.map(([file, inset]) => <img key={file} src={asset(file)} alt=""
        style={{ inset: inset + '%', width: 100 - 2 * inset + '%' }} />)}
      <img src={asset('57974.svg')} alt="" style={{ left: '50%', top: '8%', width: '43%', height: '42%' }} />
      <img src={asset('4b2a5.svg')} alt="" style={{ left: '7%', top: '50%', width: '43%', height: '42%' }} />
    </div>
    <div className="deck-face">
      {[
        ['04b55.svg', 0], ['b015e.svg', 2], ['a980b.svg', 14],
        ['03397.svg', 23.5], ['2acf1.svg', 32.5],
      ].map(([file, inset]) => <img key={file} src={asset(String(file))} alt=""
        style={{ inset: inset + '%', width: 100 - Number(inset) * 2 + '%' }} />)}
    </div>
    <div className="record-art">
      <img src={asset(tracks[index].artwork)} alt="" />
    </div>
  </div>
}

export function MusicSection({ global = false }: { global?: boolean }) {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const platter = useRef<HTMLDivElement>(null)
  const arm = useRef<HTMLButtonElement>(null)
  const slots = useRef<(HTMLSpanElement | null)[]>([])
  const discs = useRef<(HTMLDivElement | null)[]>([])
  const controller = useRef<{ toggle: (fromArm?: boolean) => void; startStop: () => void; select: (index: number | null) => void;
    step: (delta: number) => void; seek: (time: number) => void; setVolume: (volume: number) => void;
    touchGrip: () => void; startArmSeek: () => boolean; moveArmSeek: (rotation: number, progress: number | null) => void; endArmSeek: (cancelled: boolean) => void }>(null)
  const [track, setTrack] = useState<number | null>(firstTrack)
  const [mode, setMode] = useState<Mode>('idle')
  const [motorRunning, setMotorRunning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [armUsed, setArmUsed] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [continuous, setContinuous] = useState(() => global && getPlayback().continuous)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [visible, setVisible] = useState(false)
  const [status, setStatus] = useState('')
  const [effectSettings, setEffectSettings] = useState(readEffects)
  const settingsRef = useRef(effectSettings)
  const sound = useRef<TurntableEffects>(null)

  useLayoutEffect(() => {
    const player = getPlayback()
    const effects = new TurntableEffects(settingsRef.current)
    sound.current = effects
    setVolume(player.volume)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const motor = { speed: 0 }
    let motorTarget = 0
    let selected: number | null = firstTrack
    let lastSelected = firstTrack
    let state: Mode = 'idle'
    let locked = false
    let armSeek: { progress: number | null; onGroove: boolean; rotation: number; movedAt: number } | null = null
    let armOnRecord = false
    let inView = false
    let disposed = false
    let angle = 0
    let flight: Flight | null = null
    let points: Point[] = []
    let deck: Point
    let timeline: gsap.core.Timeline | undefined
    let motorTween: gsap.core.Tween | undefined
    const seekMotion = { offset: 0 }
    let seekTween: gsap.core.Tween | undefined
    let playbackRequest = 0
    let wantsPlayback = false
    let playbackReady = false
    let transferPlaybackFailed = false
    const armElement = arm.current!
    gsap.set(armElement, { rotation: restAngle })
    const rotateArm = gsap.quickSetter(armElement, 'rotation', 'deg')

    function measure() {
      const base = stage.current!.getBoundingClientRect()
      function point(element: Element): Point {
        const rect = element.getBoundingClientRect()
        return { x: rect.left - base.left + rect.width / 2, y: rect.top - base.top + rect.height / 2, width: rect.width }
      }
      deck = point(platter.current!)
      points = slots.current.map(element => point(element!))
      paintLayout()
    }

    function paintLayout() {
      discs.current.forEach((_, index) => paintDisc(index))
      platter.current!.dataset.loaded = String(selected !== null && selected !== flight?.track)
    }

    function paintDisc(index: number) {
      const disc = discs.current[index]
      if (!disc) return
      const active = flight?.track === index ? flight : null
      const mounted = selected === index
      const position = mounted ? deck : points[index]
      let { x, y, width } = position
      if (active) {
        const from = active.from === deckPosition ? deck : points[active.from]
        const to = active.to === deckPosition ? deck : points[active.to]
        const progress = active.progress
        x = gsap.utils.interpolate(from.x, to.x, progress)
        y = gsap.utils.interpolate(from.y, to.y, progress) - Math.sin(progress * Math.PI) * Math.min(54, deck.width * 0.16)
        width = gsap.utils.interpolate(from.width, to.width, progress)
      }
      disc.style.transform = 'translate3d(' + (x - width / 2) + 'px,' + (y - width / 2) + 'px,0) scale(' + width / 332 + ')'
      disc.dataset.position = active ? 'flight' : mounted ? 'deck' : 'crate'
      disc.style.setProperty('--deck-mix', String(active ? active.to === deckPosition ? active.progress : 1 - active.progress : Number(mounted)))
      disc.firstElementChild!.setAttribute('style', 'transform: rotate(' + (mounted || active ? angle : 0) + 'deg)')
    }

    function spin(_time: number, delta: number) {
      if (!inView) return
      if (state === 'playing' && !locked && !armSeek) {
        rotateArm(grooveAngle(player.time, player.duration) + (motion.matches ? 0 : seekMotion.offset))
      }
      if (motion.matches || selected === null || motor.speed === 0) return
      angle = (angle + Math.min(delta, 50) * motor.speed * 0.006) % 360
      const face = discs.current[selected]?.firstElementChild as HTMLElement | null
      if (face) face.style.transform = 'rotate(' + angle + 'deg)'
    }

    function setMotor(speed: number, seconds: number) {
      if (speed === motorTarget) return
      motorTarget = speed
      setMotorRunning(speed > 0)
      motorTween?.kill()
      motorTween = gsap.to(motor, { speed, duration: motion.matches ? 0 : seconds, ease: 'power2.out' })
    }

    function changeMode(next: Mode) {
      state = next
      setMode(next)
    }

    function finish() {
      locked = false
      setBusy(false)
      if (playbackReady) {
        if (player.ended) completeTrack()
        else changeMode('playing')
      }
    }

    function begin() {
      locked = true
      seekTween?.kill()
      seekMotion.offset = 0
      setBusy(true)
      setStatus('')
      timeline = gsap.timeline()
      return timeline
    }

    function setContact(contact: boolean) {
      if (contact === armOnRecord) return
      armOnRecord = contact
      effects.hit(contact ? 'needleDrop' : 'needleLift')
      effects.setGroove(contact)
    }

    function moveArm(sequence: gsap.core.Timeline, rotation: number, at: number) {
      const time = motion.matches ? 0 : 1
      const parked = rotation === restAngle
      sequence.call(() => setContact(false), [], at)
        .to(armElement, { '--arm-lift': '3px', duration: 0.07 * time }, at)
        .to(armElement, { rotation, duration: 0.23 * time, ease: config.ease }, at + 0.07 * time)
        .to(armElement, { '--arm-lift': '0px', duration: 0.1 * time }, at + 0.30 * time)
      if (!parked) sequence.call(() => setContact(true), [], at + 0.4 * time)
    }

    function completeTrack() {
      pausePlayback()
      seekTween?.kill()
      seekMotion.offset = 0
      rotateArm(grooveAngle(1, 1))
      setCurrentTime(player.duration)
      changeMode('completed')
    }

    function pausePlayback() {
      wantsPlayback = false
      playbackReady = false
      playbackRequest++
      player.pause()
      effects.setGroove(false)
    }

    function playbackFailed() {
      pausePlayback()
      if (locked) {
        timeline?.kill()
        gsap.set(armElement, { '--arm-lift': '0px' })
        finish()
      }
      setMotor(0, 0.44)
      setContact(false)
      gsap.to(armElement, { rotation: restAngle, duration: motion.matches ? 0 : 0.28 })
      changeMode('paused')
      setStatus('Audio could not start. Press Play to try again.')
    }

    async function startPlayback() {
      const request = ++playbackRequest
      wantsPlayback = true
      setStatus('')
      try {
        await player.play()
        if (!disposed && request === playbackRequest) {
          playbackReady = true
          if (state !== 'switching') effects.setGroove(armOnRecord)
          if (!locked) changeMode('playing')
          setStatus('')
        }
      } catch {
        if (!disposed && request === playbackRequest) {
          if (locked && state === 'switching') transferPlaybackFailed = true
          else playbackFailed()
        }
      }
    }

    function stopMotor() {
      if (selected === null || locked || armSeek) return
      const sequence = begin()
      pausePlayback()
      player.seek(0)
      setCurrentTime(player.time)
      setMotor(0, 0.55)
      changeMode('stopped')
      moveArm(sequence, restAngle, 0)
      sequence.call(finish)
    }

    function toggle(fromArm = false) {
      if (selected === null || locked || armSeek) return
      effects.unlock()
      if (fromArm) setArmUsed(true)
      if (wantsPlayback || state === 'playing') {
        pausePlayback()
        seekTween?.kill()
        seekMotion.offset = 0
        setCurrentTime(player.time)
        changeMode('paused')
        return
      }
      setMotor(config.rpm, 0.44)
      const restart = player.duration > 0 && player.time >= player.duration
      if (armOnRecord && !restart) {
        if (!motion.matches) {
          seekMotion.offset = Number(gsap.getProperty(armElement, 'rotation')) - grooveAngle(player.time, player.duration)
          seekTween = gsap.to(seekMotion, { offset: 0, duration: 0.3, ease: 'power2.out' })
        }
        void startPlayback()
        return
      }
      const sequence = begin()
      moveArm(sequence, grooveAngle(restart ? 0 : player.time, player.duration), 0)
      sequence.call(finish)
      void startPlayback()
    }

    function select(next: number | null) {
      if (locked || armSeek || next === selected) return
      effects.unlock()
      const sequence = begin()
      const previous = selected
      const time = motion.matches ? 0 : 1
      pausePlayback()
      changeMode('switching')
      setMotor(0, 0.36)
      moveArm(sequence, restAngle, 0)

      function transfer(index: number, from: number, to: number, seconds: number, at: number) {
        const path = { track: index, from, to, progress: 0 }
        sequence.call(() => {
          flight = path
          paintLayout()
          if (from === deckPosition) effects.hit('recordRemoval')
        }, [], at)
          .to(path, { progress: 1, duration: seconds * time, ease: config.ease, onUpdate: () => paintDisc(index) }, at)
          .call(() => {
            flight = null
            selected = to === deckPosition ? index : null
            paintLayout()
            setTrack(selected)
            if (to === deckPosition) effects.hit('recordPlacement')
          }, [], at + seconds * time)
      }

      const outgoingAt = 0.4 * time
      const incomingAt = outgoingAt + (previous === null ? 0 : config.returnTime * time)
      if (previous !== null) transfer(previous, deckPosition, previous, config.returnTime, outgoingAt)
      if (next === null) {
        sequence.call(() => {
          player.load(null)
          setCurrentTime(0)
          setDuration(0)
          changeMode('ejected')
          finish()
        })
        return
      }
      transferPlaybackFailed = false
      player.load(tracks[next])
      player.muteForTransfer()
      void startPlayback()
      sequence.call(() => { angle = 0 }, [], incomingAt)
      transfer(next, next, deckPosition, config.loadTime, incomingAt)
      const needleAt = incomingAt + config.loadTime * time
      sequence.call(() => {
        lastSelected = next
        setCurrentTime(0)
        setDuration(player.duration)
        setMotor(config.rpm, 0.42)
      }, [], needleAt)
      moveArm(sequence, grooveAngle(0, 0), needleAt)
      sequence.call(() => {
        player.finishTransfer()
        if (transferPlaybackFailed) {
          playbackFailed()
          return
        }
        finish()
      })
    }

    controller.current = {
      toggle, select,
      startStop: () => {
        if (selected === null || locked || armSeek) return
        effects.unlock()
        effects.hit('buttonClick')
        if (motorTarget > 0) stopMotor()
        else toggle()
      },
      step: delta => {
        const order = global ? listeningOrder : tracks.map((_, index) => index)
        select(order[(order.indexOf(lastSelected) + delta + order.length) % order.length])
      },
      seek: time => {
        if (locked || armSeek || selected === null) return
        const wasEnded = player.ended
        player.seek(time)
        setCurrentTime(player.time)
        if (wasEnded && wantsPlayback && time < player.duration) void startPlayback()
        if (state !== 'playing') {
          if (armOnRecord) rotateArm(grooveAngle(player.time, player.duration))
          if (state === 'completed' && player.time < player.duration) changeMode('paused')
          return
        }
        seekTween?.kill()
        const target = grooveAngle(player.time, player.duration)
        if (motion.matches) {
          rotateArm(target)
        } else {
          seekMotion.offset = Number(gsap.getProperty(armElement, 'rotation')) - target
          seekTween = gsap.to(seekMotion, { offset: 0, duration: 0.3, ease: 'power2.out' })
        }
      },
      setVolume: value => {
        const before = player.volume * 20
        player.setVolume(value)
        setVolume(player.volume)
        const after = player.volume * 20
        const crossedDetent = after > before
          ? Math.floor(after + 1e-8) > Math.floor(before + 1e-8)
          : Math.ceil(after - 1e-8) < Math.ceil(before - 1e-8)
        if (crossedDetent) {
          effects.unlock()
          effects.hit('volumeKnob')
        }
      },
      touchGrip: () => {
        const appleTouch = /^(iPhone|iPad|iPod)$/.test(navigator.platform) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
        if (appleTouch && !wantsPlayback && !locked && selected !== null) player.primeTouch()
      },
      startArmSeek: () => {
        if (locked || armSeek || selected === null) return false
        pausePlayback()
        effects.unlock()
        armSeek = {
          progress: null, onGroove: armOnRecord,
          rotation: Number(gsap.getProperty(armElement, 'rotation')), movedAt: performance.now() - 16,
        }
        setCurrentTime(player.time)
        seekTween?.kill()
        seekMotion.offset = 0
        setStatus('')
        setArmUsed(true)
        changeMode('paused')
        return true
      },
      moveArmSeek: (rotation, progress) => {
        if (!armSeek) return
        rotateArm(rotation)
        armSeek.onGroove = progress !== null
        setContact(armSeek.onGroove)
        const now = performance.now()
        const speed = Math.abs(rotation - armSeek.rotation) * 1000 / Math.max(8, now - armSeek.movedAt)
        armSeek.rotation = rotation
        armSeek.movedAt = now
        if (progress === null) {
          effects.stopScratch()
          return
        }
        effects.scratch(speed)
        armSeek.progress = progress
        setDuration(player.duration)
        setCurrentTime(progress * player.duration)
      },
      endArmSeek: cancelled => {
        if (!armSeek) return
        const { progress, onGroove } = armSeek
        armSeek = null
        effects.stopScratch()
        effects.unlock()
        if (progress !== null) player.seekToGroove(progress)
        setCurrentTime(player.time)
        if (!onGroove) {
          const sequence = begin()
          changeMode('parked')
          moveArm(sequence, restAngle, 0)
          sequence.call(finish)
          return
        }
        if (cancelled) {
          effects.setGroove(false)
          return
        }
        if (progress === 1) {
          completeTrack()
          return
        }
        setMotor(config.rpm, 0.44)
        void startPlayback()
      },
    }

    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(stage.current!)
    resize.observe(platter.current!)
    const visibility = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      setVisible(inView)
      if (inView) {
        gsap.ticker.add(spin)
        if (state === 'idle') setMotor(config.rpm, 0.38)
      } else {
        gsap.ticker.remove(spin)
      }
    })
    visibility.observe(section.current!)
    const unsubscribe = player.subscribe(event => {
      if (event.type === 'volumechange') setVolume(player.volume)
      if (state !== 'switching') {
        setDuration(player.duration)
        if (!armSeek) setCurrentTime(player.time)
      }
      if (event.type === 'playing' && wantsPlayback) setStatus('')
      if (event.type === 'error' && state === 'idle' && !wantsPlayback) {
        setStatus('Audio could not load. Press Play to try again.')
      } else if (event.type === 'error' && state !== 'switching') {
        playbackFailed()
      }
      if (event.type === 'ended' && wantsPlayback && !locked && !armSeek) {
        const next = listeningOrder[listeningOrder.indexOf(lastSelected) + 1]
        if (global && player.continuous && next !== undefined) select(next)
        else completeTrack()
      }
    })
    const disconnectMediaSession = player.connectMediaSession({
      play: () => { if (!wantsPlayback) toggle() },
      pause: () => { if (wantsPlayback) toggle() },
      step: step => controller.current?.step(step),
      seek: time => controller.current?.seek(time),
    })
    player.load(tracks[firstTrack])
    const silenceEffects = () => effects.silence()
    window.addEventListener('pagehide', silenceEffects)

    return () => {
      disposed = true
      window.removeEventListener('pagehide', silenceEffects)
      effects.dispose()
      sound.current = null
      controller.current = null
      unsubscribe()
      disconnectMediaSession()
      player.load(null)
      timeline?.kill()
      motorTween?.kill()
      seekTween?.kill()
      gsap.killTweensOf(armElement)
      gsap.ticker.remove(spin)
      resize.disconnect()
      visibility.disconnect()
    }
  }, [global])

  const playing = mode === 'playing'
  const updateVolume = (value: number) => controller.current?.setVolume(value)
  const controls: ControlsProps = {
    track: track === null ? null : tracks[track], currentTime, duration, volume, playing, busy, status,
    onToggle: () => controller.current?.toggle(), onStep: step => controller.current?.step(step),
    onEject: () => controller.current?.select(null), onSeek: time => controller.current?.seek(time), setVolume: updateVolume,
  }
  const music = <section id={global ? 'music' : undefined} className="music" ref={section} data-mode={mode} data-visible={visible} aria-labelledby="music-title"
      onDragStart={event => { if (event.target instanceof HTMLImageElement) event.preventDefault() }}>
      <div className="section-label"><span>04</span><span>//</span><span>MUSIC</span><hr />
        <VinylEffectsSettings settings={effectSettings} onChange={settings => {
          settingsRef.current = settings
          setEffectSettings(settings)
          saveEffects(settings)
          sound.current?.update(settings)
          sound.current?.unlock()
        }} onPreview={effect => void sound.current?.preview(effect)} />
      </div>
      <header className="title">
        {global ? <h2 id="music-title" tabIndex={-1}>MUSIC</h2> : <h1 id="music-title">MUSIC</h1>}
        <p>Produced and creative-directed by Jara.</p>
      </header>
      <div className="stage" ref={stage}>
        <div className="left-column">
          <Turntable platter={platter} arm={arm} playing={playing} motorRunning={motorRunning} gold={!armUsed}
            onTouchGrip={() => controller.current?.touchGrip()}
            showHint={!armUsed && visible && mode === 'idle' && !busy && track !== null} busy={busy} detached={track === null}
            onSeekStart={() => controller.current?.startArmSeek() ?? false}
            onSeekMove={(rotation, progress) => controller.current?.moveArmSeek(rotation, progress)} onSeekEnd={cancelled => controller.current?.endArmSeek(cancelled)}
            volume={volume} setVolume={updateVolume} onToggle={() => controller.current?.toggle(true)} onStartStop={() => controller.current?.startStop()} />
          {global ? <GlobalPlayer controls={controls} continuous={continuous} onContinuous={value => {
            getPlayback().setContinuous(value)
            setContinuous(value)
          }} onSelect={index => {
            if (index !== track) controller.current?.select(index)
            else if (!playing && mode !== 'switching') controller.current?.toggle()
          }} /> : <Controls {...controls} />}
        </div>
        <section className="crate" aria-label="Record collection">
          <h2>THE CRATE <span>· 06 RECORDS</span></h2>
          <div className="slots">
            {tracks.map((item, index) => {
              const title = global ? displayTitle(item) : item.title
              return <button className="slot" key={item.title}
                data-empty={track === index} disabled={busy || track === index}
                aria-label={track === index ? title + ' on turntable' : 'Play ' + title}
                onClick={() => controller.current?.select(index)}>
                <span className="slot-circle" ref={element => { slots.current[index] = element }} />
                <span className="slot-title" dir="auto">{title}</span>
              </button>
            })}
          </div>
        </section>
        {tracks.map((item, index) => <div className="disc" key={item.title} data-track={item.title}
          ref={element => { discs.current[index] = element }} aria-hidden="true"><RecordFace index={index} /></div>)}
      </div>
    </section>
  return global ? music : <main><BackToLab />{music}</main>
}
