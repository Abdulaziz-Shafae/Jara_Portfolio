import type { CSSProperties } from 'react'
import { asset, type Track } from './tracks'

function time(seconds: number) {
  const value = Math.floor(seconds)
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0')
}

const fill = (percent: number) => ({ '--fill': percent + '%' } as CSSProperties)

interface Props {
  track: Track | null
  currentTime: number
  duration: number
  volume: number
  playing: boolean
  busy: boolean
  status: string
  onToggle: () => void
  onStep: (step: number) => void
  onEject: () => void
  onSeek: (time: number) => void
  setVolume: (volume: number) => void
}

export function Controls(props: Props) {
  const { track, playing, currentTime, duration, volume, busy } = props
  return <div className="panel">
    <div className="metadata">
      <div className="mini"><img src={asset('33e7a.svg')} alt="" />
        {track && <img className="mini-art" src={asset(track.artwork)} alt="" />}
      </div>
      <div className="meta-text">
        <small>NOW PLAYING</small>
        <strong aria-live="polite">{track?.title ?? 'No record loaded'}</strong>
        {track && <span>Produced by JARA</span>}
      </div>
      <span className="preview">{track?.audio ? 'AUDIO' : 'SIMULATED'}</span>
      <div className="equalizer" data-playing={playing} aria-hidden="true"><i /><i /><i /><i /></div>
    </div>
    <div className="progress">
      <span>{time(currentTime)}</span>
      <input aria-label="Playback progress" aria-valuetext={time(currentTime)} type="range"
        min="0" max={duration || 1} step="0.1" value={currentTime}
        style={fill(duration ? currentTime / duration * 100 : 0)}
        onChange={event => props.onSeek(Number(event.currentTarget.value))} disabled={!track || busy} />
      <span>{time(duration)}</span>
    </div>
    <div className="transport">
      <div className="transport-buttons">
        <button aria-label="Previous track" disabled={busy} onClick={() => props.onStep(-1)}><img src={asset('f23f0.svg')} alt="" /></button>
        <button className="play" aria-label={playing ? 'Pause' : 'Play'} disabled={busy || !track} onClick={props.onToggle}>
          {playing ? <img src={asset('207af.svg')} alt="" /> : <span className="play-glyph" />}
        </button>
        <button aria-label="Next track" disabled={busy} onClick={() => props.onStep(1)}><img src={asset('24d0f.svg')} alt="" /></button>
        <button aria-label="Eject" disabled={busy || !track} onClick={props.onEject}><img src={asset('b601e.svg')} alt="" /></button>
      </div>
      <div className="volume">
        <img src={asset('04fc6.svg')} alt="" />
        <input type="range" aria-label="Volume" min="0" max="100" value={Math.round(volume * 100)} style={fill(volume * 100)}
          onChange={event => props.setVolume(Number(event.currentTarget.value) / 100)} />
      </div>
    </div>
    {props.status && <p role="status">{props.status}</p>}
  </div>
}
