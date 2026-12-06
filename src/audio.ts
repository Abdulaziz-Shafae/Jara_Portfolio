import { asset, displayTitle, type Track } from './tracks'

const mediaEvents = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking',
  'seeked', 'waiting', 'canplay', 'playing', 'pause', 'ended', 'error', 'volumechange'] as const
const continuousKey = 'jara.playback.continuous'
// R2 permits credential-free media requests from these origins.
const gainOrigins = new Set(['https://jara-portfolio.pages.dev', 'http://localhost:5173'])

class Playback {
  private media = new Audio()
  private track: Track | null = null
  private grooveSeek: { progress: number; applied: boolean; ready: Promise<void>; done: () => void } | null = null
  private transferMuted = false
  private primed = false
  private level = 0.8
  private nativeVolume: boolean
  private context?: AudioContext
  private gain?: GainNode
  continuous = false

  constructor() {
    this.media.preload = 'metadata'
    this.media.volume = this.level
    this.nativeVolume = this.media.volume === this.level
    if (!this.nativeVolume && typeof AudioContext !== 'undefined' && gainOrigins.has(location.origin)) {
      this.media.crossOrigin = 'anonymous'
    }
    try { this.continuous = localStorage.getItem(continuousKey) === 'true' } catch {}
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
  get volume() { return this.nativeVolume ? this.media.volume : this.level }
  get currentTrack() { return this.track }
  get playbackRate() { return this.media.playbackRate }
  setPlaybackRate(rate: number) { this.media.playbackRate = Math.max(0.5, Math.min(1.5, rate)) }
  setScratchMuted(muted: boolean) { this.scratchMuted = muted; this.syncMute() }
  private scratchMuted = false

  setContinuous(value: boolean) {
    this.continuous = value
    try { localStorage.setItem(continuousKey, String(value)) } catch {}
  }

  connectMediaSession(actions: { play: () => void; pause: () => void; step: (step: number) => void; seek: (time: number) => void }) {
    const session = navigator.mediaSession
    if (!session) return () => {}
    const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: actions.play,
      pause: actions.pause,
      previoustrack: () => actions.step(-1),
      nexttrack: () => actions.step(1),
      seekto: ({ seekTime }) => { if (seekTime !== undefined) actions.seek(seekTime) },
      seekbackward: ({ seekOffset = 10 }) => actions.seek(this.time - seekOffset),
      seekforward: ({ seekOffset = 10 }) => actions.seek(this.time + seekOffset),
    }
    const keys = Object.keys(handlers) as MediaSessionAction[]
    for (const key of keys) {
      try { session.setActionHandler(key, handlers[key]!) } catch {}
    }
    const update = () => {
      session.playbackState = !this.track || this.ended ? 'none' : this.paused ? 'paused' : 'playing'
      if (this.duration > 0) session.setPositionState?.({
        duration: this.duration, position: Math.max(0, Math.min(this.time, this.duration)), playbackRate: 1,
      })
      else session.setPositionState?.()
    }
    const unsubscribe = this.subscribe(update)
    return () => {
      unsubscribe()
      for (const key of keys) {
        try { session.setActionHandler(key, null) } catch {}
      }
      session.playbackState = 'none'
      session.setPositionState?.()
    }
  }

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
    if (navigator.mediaSession && typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = track ? new MediaMetadata({
        title: displayTitle(track), artist: 'JARA', artwork: [{ src: new URL(asset(track.artwork), location.href).href }],
      }) : null
    }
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
    this.resumeGain()
    const playing = this.media.play()
    return Promise.all([playing, this.grooveSeek?.ready]).then(() => { this.primed = true })
  }

  pause() { this.media.pause() }

  seek(time: number) {
    this.finishGrooveSeek()
    if (this.duration > 0) this.media.currentTime = Math.max(0, Math.min(time, this.duration))
  }

  async seekAndWait(time: number) {
    this.seek(time)
    if (!this.media.seeking) return
    await new Promise<void>(resolve => {
      const done = () => { clearTimeout(timeout); this.media.removeEventListener('seeked', done); resolve() }
      const timeout = setTimeout(done, 350)
      this.media.addEventListener('seeked', done, { once: true })
    })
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
    this.media.muted = this.transferMuted || this.grooveSeek !== null || this.scratchMuted || this.level === 0
  }

  private resumeGain() {
    if (this.media.crossOrigin !== 'anonymous') return
    try {
      if (!this.context) {
        const context = new AudioContext()
        const gain = context.createGain()
        gain.gain.value = this.level
        context.createMediaElementSource(this.media).connect(gain).connect(context.destination)
        this.context = context
        this.gain = gain
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      // The native media element remains the playback source if gain setup is unavailable.
    }
  }

  // iOS can grant media permission at touchstart even if a later drag release cannot.
  primeTouch() {
    if (this.primed || !this.media.paused || this.media.error) return
    this.primed = true
    this.resumeGain()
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

  setVolume(volume: number) {
    this.level = Math.max(0, Math.min(1, volume))
    if (this.nativeVolume) this.media.volume = this.level
    if (this.gain && this.context) this.gain.gain.setTargetAtTime(this.level, this.context.currentTime, 0.015)
    this.syncMute()
  }
}

let player: Playback | undefined

// The media element is independent of the turntable and can be shared by future routes.
export function getPlayback() {
  return player ??= new Playback()
}
