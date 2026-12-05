export class PaperSound {
  private context?: AudioContext
  private noise?: AudioBuffer
  private nextRustle = 0

  unlock() {
    if (typeof AudioContext === 'undefined') return
    this.context ??= new AudioContext()
    void this.context.resume().catch(() => {})
  }

  play(volume: number, speed: number, material: 'paper' | 'cover' | 'settle') {
    const context = this.context
    if (!volume || !context || context.state !== 'running') return
    const now = context.currentTime
    if (material !== 'settle' && now < this.nextRustle) return
    this.nextRustle = now + .075
    if (!this.noise) {
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate)
      const samples = this.noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    const source = context.createBufferSource()
    source.buffer = this.noise
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = (material === 'paper' ? 1800 : 710) + Math.random() * 200
    filter.Q.value = .65
    const envelope = context.createGain()
    const duration = material === 'cover' ? .13 : .09
    envelope.gain.setValueAtTime(0, now)
    envelope.gain.linearRampToValueAtTime(volume * Math.min(.16, .025 + speed * .039), now + .02)
    envelope.gain.exponentialRampToValueAtTime(.00001, now + duration)
    source.connect(filter).connect(envelope).connect(context.destination)
    source.start(now, Math.random() * .7, duration)
  }

  dispose() {
    void this.context?.close().catch(() => {})
  }
}
