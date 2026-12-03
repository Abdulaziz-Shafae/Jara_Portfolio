import type { CSSProperties, RefObject } from 'react'
import { asset } from './tracks'

const layers = [
  ['7bca3.svg', 33, 31, 372, 372],
  ['95139.png', 42.3, 40.3, 353.4, 353.4],
  ['ba1f4.svg', 53.46, 51.46, 331.08, 331.08],
  ['2fbd1.svg', 458.16, 15.53, 79.68, 79.68],
  ['74732.svg', 483.66, 41.03, 28.685, 28.685],
  ['1a7ad.svg', 583.46, 94.39, 15, 15],
  ['9a955.png', 540.76, 135.86, 100.397, 100.397],
  ['5dd20.svg', 556.1, 151.2, 69.72, 69.72],
] as const

function box(x: number, y: number, width: number, height: number): CSSProperties {
  return { left: x / 6.64 + '%', top: y / 4.51 + '%', width: width / 6.64 + '%', height: height / 4.51 + '%' }
}

interface Props {
  platter: RefObject<HTMLDivElement | null>
  arm: RefObject<HTMLButtonElement | null>
  playing: boolean
  busy: boolean
  detached: boolean
  volume: number
  setVolume: (volume: number) => void
  onToggle: () => void
  onStop: () => void
}

export function Turntable({ platter, arm, playing, busy, detached, volume, setVolume, onToggle, onStop }: Props) {
  return <div className="deck">
    <div className="feet" />
    <div className="body" />
    <img className="layer tattoos" style={box(-18, -14, 702, 474)} src={asset('f9716.png')} alt="" />
    <div className="lip"><i /> JARA · SOUND SYSTEM</div>
    {layers.map(([file, x, y, w, h]) =>
      <img key={file} className="layer" style={box(x, y, w, h)} src={asset(file)} alt="" />)}
    <div className="layer" ref={platter} style={box(53.46, 51.46, 331.08, 331.08)} />
    <div className="arm-rest layer" style={box(483.5, 356.69, 29, 22)} />
    <span className="deck-label layer" style={box(578, 115, 27, 14)}>ON</span>
    <span className="deck-label layer" style={box(578, 233, 27, 14)}>VOL</span>
    <div className="knob layer" style={box(556.1, 151.2, 69.72, 69.72)}>
      <span style={{ transform: 'rotate(' + (-135 + volume * 270) + 'deg)' }} />
      <input aria-label="Volume knob" type="range" min="0" max="100" value={Math.round(volume * 100)}
        onChange={event => setVolume(Number(event.currentTarget.value) / 100)} />
    </div>
    <button className="tonearm layer" ref={arm} style={box(333.36, 6.91, 204.073, 332.397)}
      onClick={onToggle} aria-label={playing ? 'Lift tonearm and pause' : 'Lower tonearm and play'} disabled={busy || detached}>
      <span><img src={asset('cc1c5.svg')} alt="" /></span>
    </button>
    <button className="stop layer" style={box(551, 276, 54, 31)} onClick={onStop} disabled={busy || detached}>STOP</button>
  </div>
}
