import type { Track } from './tracks'

const mediaEvents = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking',
  'seeked', 'waiting', 'playing', 'pause', 'ended', 'error'] as const

class Playback {
  private media = new Audio()
  private track: Track | null = null

  constructor() {
    this.media.preload = 'metadata'
  }

  get duration() {
    return Number.isFinite(this.media.duration) ? this.media.duration : 0
  }

  get time() { return this.media.currentTime }
  get paused() { return this.media.paused }
  get ended() { return this.media.ended }

  subscribe(listener: (event: Event) => void) {
    mediaEvents.forEach(event => this.media.addEventListener(event, listener))
    return () => mediaEvents.forEach(event => this.media.removeEventListener(event, listener))
  }

  load(track: Track | null) {
    if (track === this.track) return
    this.pause()
    this.track = track
    if (track) this.media.src = track.audio
    else this.media.removeAttribute('src')
    this.media.load()
  }

  play() {
    // Reload a resource that failed so an explicit retry can recover.
    if (this.media.error) this.media.load()
    if (this.duration > 0 && this.time >= this.duration) this.seek(0)
    return this.media.play()
  }

  pause() { this.media.pause() }

  seek(time: number) {
    if (this.duration > 0) this.media.currentTime = Math.max(0, Math.min(time, this.duration))
  }

  setVolume(volume: number) { this.media.volume = volume }
}

let player: Playback | undefined

// The media element is independent of the turntable and can be shared by future routes.
export function getPlayback() {
  return player ??= new Playback()
}
