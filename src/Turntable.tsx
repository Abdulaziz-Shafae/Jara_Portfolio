import { useRef } from 'react'
import type { CSSProperties, PointerEvent, RefObject } from 'react'
import { asset } from './tracks'

const layers = [
  ['ba1f4.svg', 53.46, 51.46, 331.08, 331.08],
  ['9a955.png', 540.76, 135.86, 100.397, 100.397],
] as const

const record = { x: 53.46, y: 51.46, diameter: 331.08 }
const platterSize = 372
const platterCenter = platterSize / 2
const tickCount = 158
const tickAngles = Array.from({ length: tickCount }, (_, index) => index * 360 / tickCount)
const sourceBox = { x: 333.36, y: 6.91, width: 204.073, height: 332.397 }
const pivot = { x: sourceBox.x + sourceBox.width * 0.802, y: sourceBox.y + sourceBox.height * 0.164 }
const restPad = { x: 483.5, y: 356.69, width: 29, height: 22 }
// The exposed stylus tip in the original artwork, before rotating around the pivot.
const sourceStylus = { x: 352.98, y: 316.46 }
const padCenter = { x: restPad.x + restPad.width / 2, y: restPad.y + restPad.height / 2 }
const restX = padCenter.x - pivot.x
const restY = padCenter.y - pivot.y
const armLength = Math.hypot(restX, restY)
const artworkSize = armLength / Math.hypot(sourceStylus.x - pivot.x, sourceStylus.y - pivot.y)
// Bake the longer parked dimensions into the artwork box, keeping the same pivot.
const armBox = {
  x: pivot.x + (sourceBox.x - pivot.x) * artworkSize,
  y: pivot.y + (sourceBox.y - pivot.y) * artworkSize,
  width: sourceBox.width * artworkSize,
  height: sourceBox.height * artworkSize,
}
const stylusBearing = Math.atan2(sourceStylus.y - pivot.y, sourceStylus.x - pivot.x)
export const restAngle = (Math.atan2(restY, restX) - stylusBearing) * 180 / Math.PI
const centerX = record.x + record.diameter / 2 - pivot.x
const centerY = record.y + record.diameter / 2 - pivot.y
const centerDistance = Math.hypot(centerX, centerY)
const centerBearing = Math.atan2(centerY, centerX)
const outerGroove = record.diameter * 0.48
const innerGroove = record.diameter * 0.285

export function grooveAngle(currentTime: number, duration: number) {
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0
  const radius = outerGroove + (innerGroove - outerGroove) * progress
  const offset = Math.acos((armLength ** 2 + centerDistance ** 2 - radius ** 2) / (2 * armLength * centerDistance))
  return (centerBearing - offset - stylusBearing) * 180 / Math.PI
}

function grooveProgress(rotation: number) {
  if (rotation < grooveAngle(0, 1)) return null
  if (rotation >= grooveAngle(1, 1)) return 1
  const offset = stylusBearing + rotation * Math.PI / 180 - centerBearing
  const radius = Math.hypot(centerDistance - armLength * Math.cos(offset), armLength * Math.sin(offset))
  return Math.max(0, Math.min(1, (outerGroove - radius) / (outerGroove - innerGroove)))
}

function box(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: x / 6.64 + '%', top: y / 4.51 + '%', width: width / 6.64 + '%', height: height / 4.51 + '%' }
}

interface Props {
  platter: RefObject<HTMLDivElement | null>
  arm: RefObject<HTMLButtonElement | null>
  playing: boolean
  motorRunning: boolean
  showHint: boolean
  gold: boolean
  busy: boolean
  detached: boolean
  volume: number
  setVolume: (volume: number) => void
  onToggle: () => void
  onStartStop: () => void
  onTouchGrip: () => void
  onSeekStart: () => boolean
  onSeekMove: (rotation: number, progress: number | null) => void
  onSeekEnd: (cancelled: boolean) => void
}

export function Turntable({ platter, arm, playing, motorRunning, showHint, gold, busy, detached, volume, setVolume, onToggle, onStartStop,
  onTouchGrip, onSeekStart, onSeekMove, onSeekEnd }: Props) {
  const gesture = useRef<{ id: number; x: number; y: number; bearing: number; rotation: number; dragging: boolean }>(null)
  const suppressClick = useRef(false)

  function bearing(event: PointerEvent<HTMLButtonElement>) {
    const deck = event.currentTarget.closest('.deck')!.getBoundingClientRect()
    return Math.atan2((event.clientY - deck.top) * 451 / deck.height - pivot.y,
      (event.clientX - deck.left) * 664 / deck.width - pivot.x)
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || busy || detached) return
    event.currentTarget.dataset.held = 'true'
    suppressClick.current = false
    const matrix = new DOMMatrix(getComputedStyle(event.currentTarget).transform)
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, bearing: bearing(event),
      rotation: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI, dragging: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    if (!active.dragging) {
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 6) return
      suppressClick.current = true
      if (!onSeekStart()) return
      active.dragging = true
      event.currentTarget.dataset.dragging = 'true'
    }
    const delta = bearing(event) - active.bearing
    const rawAngle = active.rotation + Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI
    const rotation = Math.max(restAngle, Math.min(grooveAngle(1, 1), rawAngle))
    onSeekMove(rotation, grooveProgress(rotation))
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    const active = gesture.current
    if (!active || active.id !== event.pointerId) return
    gesture.current = null
    delete event.currentTarget.dataset.held
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const cancelled = event.type !== 'pointerup'
    suppressClick.current ||= cancelled
    if (active.dragging) {
      delete event.currentTarget.dataset.dragging
      onSeekEnd(cancelled)
    }
  }

  return <div className="deck">
    <div className="feet" />
    <div className="body" />
    <img className="layer tattoos" style={box(-18, -14, 702, 474)} src={asset('f9716.png')} alt="" />
    <div className="lip"><i /> JARA · SOUND SYSTEM</div>
    <svg className="layer platter-markings" aria-hidden="true" viewBox={`0 0 ${platterSize} ${platterSize}`}
      style={box(record.x + record.diameter / 2 - platterCenter, record.y + record.diameter / 2 - platterCenter, platterSize, platterSize)}>
      <image href={asset('7bca3.svg')} width={platterSize} height={platterSize} />
      <g stroke="#2b2b2b" strokeWidth="2.5">
        {tickAngles.map(angle => <line key={angle} x1={platterCenter} y1="9.3" x2={platterCenter} y2="15.3"
          transform={`rotate(${angle} ${platterCenter} ${platterCenter})`} />)}
      </g>
    </svg>
    {layers.map(([file, x, y, w, h]) =>
      <img key={file} className="layer" style={box(x, y, w, h)} src={asset(file)} alt="" />)}
    <div className="platter-overlay layer" ref={platter} style={box(record.x, record.y, record.diameter, record.diameter)} aria-hidden="true">
      <div className="record-sheen" />
      <img className="spindle" src={asset('d9cbf.svg')} alt="" />
    </div>
    <div className="pivot-base layer" style={box(pivot.x - 33.18, pivot.y - 33.18, 66.36, 66.36)} />
    <div className="arm-rest layer" style={box(restPad.x, restPad.y, restPad.width, restPad.height)} />
    <div className="deck-led layer" style={box(583.46, 94.39, 15, 15)} data-lit={playing} aria-hidden="true">
      <svg viewBox="0 0 19 19">
        <circle cx="9.5" cy="9.5" r="8" />
      </svg>
    </div>
    <span className="deck-label layer" style={box(578, 115, 27, 14)}>ON</span>
    <span className="deck-label layer" style={box(578, 233, 27, 14)}>VOL</span>
    <div className="knob layer" style={box(556.1, 151.2, 69.72, 69.72)}>
      <span style={{ transform: 'rotate(' + (-135 + volume * 270) + 'deg)' }} />
      <input aria-label="Volume knob" type="range" min="0" max="100" value={Math.round(volume * 100)}
        onChange={event => setVolume(Number(event.currentTarget.value) / 100)} />
    </div>
    <div className="arm-layer">
      <button className="tonearm layer" ref={arm} style={box(armBox.x, armBox.y, armBox.width, armBox.height)} data-hint={showHint} data-gold={gold}
        onTouchStart={event => { if (event.nativeEvent.isTrusted && event.touches.length === 1 && !busy && !detached) onTouchGrip() }}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onClick={event => { if (event.detail === 0 || !suppressClick.current) onToggle() }}
        aria-label={playing ? 'Lift tonearm and pause' : 'Lower tonearm and play'} disabled={busy || detached}>
        <span className="arm-art"><img src={asset('cc1c5.svg')} alt="" draggable={false} /></span>
        <span className="arm-tooltip" aria-hidden="true">{playing ? 'CLICK TO PAUSE · DRAG TO SEEK' : 'CLICK TO PLAY · DRAG TO SEEK'}</span>
      </button>
    </div>
    <button className="stop layer" style={box(551, 276, 54, 31)} data-playing={motorRunning} onClick={onStartStop} disabled={busy || detached}>{motorRunning ? 'STOP' : 'START'}</button>
  </div>
}
