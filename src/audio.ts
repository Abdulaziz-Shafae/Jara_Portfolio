import type { Track } from './tracks'

export class Playback {
  private media = new Audio()
  private started: number | null = null
  private position = 0
  private track: Track | null = null

  get duration() {
    const actual = this.media.duration
    return this.track?.audio && Number.isFinite(actual) ? actual : this.track?.duration ?? 0
  }

  get time() {
    if (this.track?.audio) return this.media.currentTime
    const elapsed = this.started === null ? 0 : (performance.now() - this.started) / 1000
    return Math.min(this.position + elapsed, this.duration)
  }

  load(track: Track | null) {
    this.pause()
    this.track = track
    this.position = 0
    if (track?.audio) this.media.src = track.audio
    else this.media.removeAttribute('src')
    this.media.load()
  }

  async play(restartAtEnd = true) {
    if (!restartAtEnd && this.time >= this.duration) return
    if (this.time >= this.duration) this.seek(0)
    if (this.track?.audio) await this.media.play()
    else this.started = performance.now()
  }

  pause() {
    this.position = this.time
    this.started = null
    this.media.pause()
  }

  seek(time: number) {
    const position = Math.max(0, Math.min(time, this.duration))
    if (this.track?.audio) this.media.currentTime = position
    else {
      this.position = position
      if (this.started !== null) this.started = performance.now()
    }
  }

  setVolume(volume: number) {
    this.media.volume = volume
  }
}
