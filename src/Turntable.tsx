import type { CSSProperties, RefObject } from 'react'
import { asset } from './tracks'

const layers = [
  ['7bca3.svg', 33, 31, 372, 372],
  ['95139.png', 42.3, 40.3, 353.4, 353.4],
  ['ba1f4.svg', 53.46, 51.46, 331.08, 331.08],
  ['2fbd1.svg', 458.16, 15.53, 79.68, 79.68],
  ['74732.svg', 483.66, 41.03, 28.685, 28.685],
  ['9a955.png', 540.76, 135.86, 100.397, 100.397],
  ['5dd20.svg', 556.1, 151.2, 69.72, 69.72],
] as const

const record = { x: 53.46, y: 51.46, diameter: 331.08 }
const armBox = { x: 333.36, y: 6.91, width: 204.073, height: 332.397 }
const pivot = { x: armBox.x + armBox.width * 0.802, y: armBox.y + armBox.height * 0.164 }
// Center of the red stylus tip in the mounted artwork, after its 28° rotation.
const stylus = { x: 355.6, y: 313.9 }
const armLength = Math.hypot(stylus.x - pivot.x, stylus.y - pivot.y)
const stylusBearing = Math.atan2(stylus.y - pivot.y, stylus.x - pivot.x)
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

function box(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: x / 6.64 + '%', top: y / 4.51 + '%', width: width / 6.64 + '%', height: height / 4.51 + '%' }
}

interface Props {
  platter: RefObject<HTMLDivElement | null>
  arm: RefObject<HTMLButtonElement | null>
  playing: boolean
  showHint: boolean
  busy: boolean
  detached: boolean
  volume: number
  setVolume: (volume: number) => void
  onToggle: () => void
  onStartStop: () => void
}

export function Turntable({ platter, arm, playing, showHint, busy, detached, volume, setVolume, onToggle, onStartStop }: Props) {
  return <div className="deck">
    <div className="feet" />
    <div className="body" />
    <img className="layer tattoos" style={box(-18, -14, 702, 474)} src={asset('f9716.png')} alt="" />
    <div className="lip"><i /> JARA · SOUND SYSTEM</div>
    {layers.map(([file, x, y, w, h]) =>
      <img key={file} className="layer" style={box(x, y, w, h)} src={asset(file)} alt="" />)}
    <div className="layer" ref={platter} style={box(record.x, record.y, record.diameter, record.diameter)} />
    <div className="arm-rest layer" style={box(483.5, 356.69, 29, 22)} />
    <div className="deck-led layer" style={box(583.46, 94.39, 15, 15)} data-lit={playing} aria-hidden="true">
      <svg viewBox="0 0 19 19">
        <circle cx="9.5" cy="9.5" r="8.5" strokeWidth="2" stroke="white" />
      </svg>
    </div>
    <span className="deck-label layer" style={box(578, 115, 27, 14)}>ON</span>
    <span className="deck-label layer" style={box(578, 233, 27, 14)}>VOL</span>
    <div className="knob layer" style={box(556.1, 151.2, 69.72, 69.72)}>
      <span style={{ transform: 'rotate(' + (-135 + volume * 270) + 'deg)' }} />
      <input aria-label="Volume knob" type="range" min="0" max="100" value={Math.round(volume * 100)}
        onChange={event => setVolume(Number(event.currentTarget.value) / 100)} />
    </div>
    <button className="tonearm layer" ref={arm} style={box(armBox.x, armBox.y, armBox.width, armBox.height)} data-hint={showHint}
      onClick={onToggle} aria-label={playing ? 'Lift tonearm and pause' : 'Lower tonearm and play'} disabled={busy || detached}>
      <span className="arm-art"><img src={asset('cc1c5.svg')} alt="" /></span>
      <span className="arm-tooltip" aria-hidden="true">{playing ? 'CLICK TO PAUSE' : 'CLICK TO PLAY'}</span>
    </button>
    <button className="stop layer" style={box(551, 276, 54, 31)} data-playing={playing} onClick={onStartStop} disabled={busy || detached}>{playing ? 'STOP' : 'START'}</button>
  </div>
}
