import type { Track } from './tracks'

const mediaEvents = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking',
  'seeked', 'waiting', 'playing', 'pause', 'ended', 'error'] as const

class Playback {
  private media = new Audio()
  private track: Track | null = null
  private grooveSeek: { progress: number; applied: boolean; ready: Promise<void>; done: () => void } | null = null
  private transferMuted = false
  private primed = false

  constructor() {
    this.media.preload = 'metadata'
    this.media.addEventListener('loadedmetadata', () => this.applyGrooveSeek())
    this.media.addEventListener('seeked', () => {
      if (this.grooveSeek?.applied && !this.media.seeking) this.finishGrooveSeek()
    })
  }

  get duration() {
    return Number.isFinite(this.media.duration) ? this.media.duration : 0
  }

  get time() { return this.grooveSeek ? this.grooveSeek.progress * this.duration : this.media.currentTime }
  get paused() { return this.media.paused }
  get ended() { return this.media.ended }

  subscribe(listener: (event: Event) => void) {
    mediaEvents.forEach(event => this.media.addEventListener(event, listener))
    return () => mediaEvents.forEach(event => this.media.removeEventListener(event, listener))
  }

  load(track: Track | null) {
    if (track === this.track) return
    this.pause()
    this.transferMuted = false
    this.finishGrooveSeek()
    this.track = track
    if (track) this.media.src = track.audio
    else this.media.removeAttribute('src')
    this.media.load()
  }

  play() {
    // Reload a resource that failed so an explicit retry can recover.
    if (this.media.error) {
      if (this.grooveSeek) this.grooveSeek.applied = false
      this.media.load()
    }
    if (!this.grooveSeek && this.duration > 0 && this.time >= this.duration) this.seek(0)
    const playing = this.media.play()
    return Promise.all([playing, this.grooveSeek?.ready]).then(() => { this.primed = true })
  }

  pause() { this.media.pause() }

  seek(time: number) {
    this.finishGrooveSeek()
    if (this.duration > 0) this.media.currentTime = Math.max(0, Math.min(time, this.duration))
  }

  seekToGroove(progress: number) {
    this.grooveSeek?.done()
    let done!: () => void
    const ready = new Promise<void>(resolve => { done = resolve })
    this.grooveSeek = { progress, applied: false, ready, done }
    this.syncMute()
    this.applyGrooveSeek()
  }

  private applyGrooveSeek() {
    const pending = this.grooveSeek
    if (!pending || pending.applied || !this.duration || !this.media.readyState) return
    pending.applied = true
    this.media.currentTime = pending.progress * this.duration
    if (!this.media.seeking) this.finishGrooveSeek()
  }

  private finishGrooveSeek() {
    this.grooveSeek?.done()
    this.grooveSeek = null
    this.syncMute()
  }

  private syncMute() {
    this.media.muted = this.transferMuted || this.grooveSeek !== null
  }

  // iOS can grant media permission at touchstart even if a later drag release cannot.
  primeTouch() {
    if (this.primed || !this.media.paused || this.media.error) return
    this.primed = true
    this.media.muted = true
    const attempt = this.media.play()
    this.media.pause()
    this.syncMute()
    void attempt.catch(error => {
      if (error.name !== 'AbortError') this.primed = false
    })
  }

  // Start the media element within the selection gesture, while the record is in flight.
  muteForTransfer() {
    this.transferMuted = true
    this.syncMute()
  }

  finishTransfer() {
    if (this.time > 0) this.seek(0)
    this.transferMuted = false
    this.syncMute()
  }

  setVolume(volume: number) { this.media.volume = volume }
}

let player: Playback | undefined

// The media element is independent of the turntable and can be shared by future routes.
export function getPlayback() {
  return player ??= new Playback()
}
