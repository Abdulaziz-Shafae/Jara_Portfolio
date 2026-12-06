import type { CSSProperties, ReactNode } from 'react'
import { asset, displayTitle, type Track } from './tracks'

export function time(seconds: number) {
  const value = Math.floor(seconds)
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0')
}

const fill = (percent: number) => ({ '--fill': percent + '%' } as CSSProperties)

export interface ControlsProps {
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
  vinyl?: ReactNode
  onTrackList?: () => void
  listOpen?: boolean
  minimize?: ReactNode
  extra?: ReactNode
  compact?: boolean
}

export function Controls(props: ControlsProps) {
  const { track, playing, currentTime, duration, volume, busy } = props
  return <div className="panel">
    <div className="metadata">
      {props.vinyl ?? <div className="mini"><img src={asset('33e7a.svg')} alt="" />
        {track && <img className="mini-art" src={asset(track.artwork)} alt="" />}
      </div>}
      <div className="meta-text" inert={props.compact}>
        <small>NOW PLAYING</small>
        <strong aria-live="polite">{props.onTrackList
          ? <button className="track-list-trigger" type="button" onClick={props.onTrackList} aria-expanded={props.listOpen} aria-controls="global-vinyl-tracks">
            <span>{track ? displayTitle(track) : 'Choose a record'}</span><svg className="track-list-chevron" viewBox="0 0 20 20" width="20" height="20" fill="none" aria-hidden="true"><path d="m4.5 7.5 5.5 5 5.5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          : track?.title ?? 'No record loaded'}</strong>
        {track && <span>Produced by JARA</span>}
      </div>
      {track && <span className="preview">AUDIO</span>}
      <div className="equalizer" data-playing={playing} aria-hidden="true"><i /><i /><i /><i /></div>
      {props.minimize}
    </div>
    <div className="progress" inert={props.compact}>
      <span>{time(currentTime)}</span>
      <input aria-label="Playback progress" aria-valuetext={time(currentTime)} type="range"
        min="0" max={duration || 1} step="0.1" value={currentTime}
        style={fill(duration ? currentTime / duration * 100 : 0)}
        onChange={event => props.onSeek(Number(event.currentTarget.value))} disabled={!track || busy} />
      <span>{time(duration)}</span>
    </div>
    <div className="transport" inert={props.compact}>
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
    {props.extra}
    {props.status && <p role="status">{props.status}</p>}
  </div>
}
