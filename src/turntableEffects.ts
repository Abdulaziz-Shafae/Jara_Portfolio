export const effects = {
  needleDrop: { label: 'Needle Drop', volume: 50 },
  needleLift: { label: 'Needle Lift', volume: 50 },
  scratch: { label: 'Vinyl Scratch', volume: 7 },
  crackle: { label: 'Vinyl Crackle', volume: 6 },
  buttonClick: { label: 'Button Click', volume: 50 },
  recordPlacement: { label: 'Record Placement', volume: 44 },
  recordRemoval: { label: 'Record Removal', volume: 42 },
  volumeKnob: { label: 'Volume Knob', volume: 15 },
} as const

export type Effect = keyof typeof effects
export const effectKeys = Object.keys(effects) as Effect[]
export type EffectSettings = { enabled: boolean; volumes: Record<Effect, number> }
export const defaultEffects: EffectSettings = {
  enabled: true,
  volumes: Object.fromEntries(effectKeys.map(key => [key, effects[key].volume])) as Record<Effect, number>,
}
const storageKey = 'jara.vinyl.effects.v1'

export function readEffects(): EffectSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved) return defaultEffects
    const volumes = { ...defaultEffects.volumes }
    for (const key of effectKeys) {
      const value = saved.volumes?.[key]
      if (Number.isFinite(value)) volumes[key] = Math.round(Math.max(0, Math.min(100, value)))
    }
    return { enabled: saved.enabled !== false, volumes }
  } catch {
    return defaultEffects
  }
}

export function saveEffects(settings: EffectSettings) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings))
  } catch {
    // Playback and session settings still work if storage is unavailable.
  }
}

type Impact = { at: number; frequency: number; decay: number; body: number; texture: number }
const impacts: Record<Exclude<Effect, 'scratch' | 'crackle'>, Impact[]> = {
  volumeKnob: [
    { at: 0, frequency: 410, decay: 0.016, body: 0.16, texture: 0.38 },
    { at: 0.009, frequency: 265, decay: 0.014, body: 0.07, texture: 0.11 },
  ],
  needleDrop: [
    { at: 0, frequency: 152, decay: 0.037, body: 0.25, texture: 0.57 },
    { at: 0.023, frequency: 290, decay: 0.015, body: 0.05, texture: 0.15 },
  ],
  needleLift: [
    { at: 0, frequency: 315, decay: 0.021, body: 0.12, texture: 0.32 },
    { at: 0.032, frequency: 530, decay: 0.013, body: 0.04, texture: 0.18 },
  ],
  buttonClick: [
    { at: 0, frequency: 370, decay: 0.019, body: 0.23, texture: 0.54 },
    { at: 0.019, frequency: 248, decay: 0.029, body: 0.11, texture: 0.21 },
  ],
  recordPlacement: [
    { at: 0, frequency: 108, decay: 0.058, body: 0.26, texture: 0.45 },
    { at: 0.028, frequency: 190, decay: 0.027, body: 0.1, texture: 0.23 },
  ],
  recordRemoval: [
    { at: 0, frequency: 175, decay: 0.054, body: 0.13, texture: 0.40 },
    { at: 0.046, frequency: 280, decay: 0.033, body: 0.06, texture: 0.23 },
  ],
}

// Original synthesis. Filtered noise models friction and dust, and damped
// resonances model the cartridge, buttons and platter. No sampled material.
function synthesize(context: AudioContext, effect: Effect) {
  const rate = context.sampleRate
  const seconds = effect === 'crackle' ? 7 : effect === 'scratch' ? 1.13 : effect === 'volumeKnob' ? 0.04 : 0.24
  const buffer = context.createBuffer(1, Math.round(rate * seconds), rate)
  const samples = buffer.getChannelData(0)
  let seed = 1234567 + effectKeys.indexOf(effect) * 69
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  let low = 0
  let slow = 0
  let dust = 0
  const tau = 2 * Math.PI
  const lowCoefficient = 1 - Math.exp(-tau * 3400 / rate)
  const slowCoefficient = 1 - Math.exp(-tau * 290 / rate)
  const dustDecay = Math.exp(-1 / (0.0018 * rate))
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const noise = 2 * random() - 1
    low += (noise - low) * lowCoefficient
    slow += (noise - slow) * slowCoefficient
    const band = low - slow
    let sample = 0
    if (effect === 'crackle') {
      if (random() < 27 / rate) dust = 0.10 + random() ** 2 * 0.54
      sample = 0.05 * low + dust * (noise * 0.38 + band * 0.62)
      dust *= dustDecay
    } else if (effect === 'scratch') {
      const grain = 0.60 + 0.23 * Math.sin(tau * 17 * t + Math.sin(tau * 5 * t))
      sample = grain * (band * 0.66 + slow * 0.35) + noise * 0.07
    } else {
      for (const impact of impacts[effect]) {
        const age = t - impact.at
        if (age < 0) continue
        const body = Math.sin(tau * impact.frequency * age) + 0.24 * Math.sin(tau * impact.frequency * 2.43 * age)
        sample += Math.min(1, age / 0.0015) * (
          Math.exp(-3 * age / impact.decay) * impact.body * body
          + Math.exp(-4 * age / impact.decay) * impact.texture * band
        )
      }
    }
    samples[i] = sample * Math.min(1, t / 0.003, (seconds - t) / 0.006)
  }
  return buffer
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode }

export class TurntableEffects {
  private context?: AudioContext
  private output?: GainNode
  private buffers = new Map<Effect, AudioBuffer>()
  private hits = new Map<Effect, number>()
  private voices = new Set<Voice>()
  private previewVoice?: Voice
  private scratchVoice?: Voice
  private scratchTimeout?: number
  private crackleVoice?: Voice
  private groove = false
  private resuming?: Promise<void>
  private settingsVersion = 0

  constructor(private settings: EffectSettings) {}

  unlock() {
    if (!this.settings.enabled) return
    const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    try {
      if (!this.context) {
        this.context = new Context()
        this.output = this.context.createGain()
        this.output.gain.value = 0.55
        this.output.connect(this.context.destination)
      }
      if (this.context.state === 'running') {
        this.syncCrackle()
      } else if (!this.resuming) {
        this.resuming = this.context.resume()
          .then(() => this.syncCrackle())
          .catch(() => {})
          .finally(() => { this.resuming = undefined })
      } else if (navigator.userActivation?.isActive) {
        // A touch release can grant activation after its drag began.
        void this.context.resume().catch(() => {})
      }
    } catch {
      // Sound effects are optional if the browser cannot open an audio context.
    }
  }

  update(settings: EffectSettings) {
    this.settings = settings
    this.settingsVersion++
    if (!settings.enabled) {
      this.silence()
      return
    }
    if (!settings.volumes.scratch) this.stopScratch()
    this.syncCrackle()
  }

  private play(effect: Effect, loop = false, level = this.settings.volumes[effect] / 100) {
    const context = this.context
    if (!this.settings.enabled || !context || !this.output || !level || this.voices.size >= 8) return
    // Drop cues from a suspended tab instead of replaying them when it resumes.
    if (context.state !== 'running') return
    let buffer = this.buffers.get(effect)
    if (!buffer) {
      buffer = synthesize(context, effect)
      this.buffers.set(effect, buffer)
    }
    const source = context.createBufferSource()
    const gain = context.createGain()
    const voice = { source, gain }
    source.buffer = buffer
    source.loop = loop
    gain.gain.value = loop ? 0 : level
    source.connect(gain).connect(this.output)
    source.onended = () => {
      this.voices.delete(voice)
      source.disconnect()
      gain.disconnect()
      if (this.previewVoice === voice) this.previewVoice = undefined
    }
    this.voices.add(voice)
    source.start()
    return voice
  }

  hit(effect: Exclude<Effect, 'scratch' | 'crackle'>) {
    const now = performance.now()
    if (now - (this.hits.get(effect) ?? -Infinity) < 70) return
    if (this.play(effect)) {
      this.hits.set(effect, now)
    } else if (this.resuming && this.settings.enabled) {
      this.hits.set(effect, now)
      const version = this.settingsVersion
      void this.resuming.then(() => {
        if (version === this.settingsVersion && performance.now() - now < 75) this.play(effect)
      })
    }
  }

  async preview(effect: Effect) {
    this.unlock()
    const context = this.context
    if (!context || !this.settings.enabled) return
    const version = this.settingsVersion
    await this.resuming
    if (this.context !== context || version !== this.settingsVersion) return
    if (this.previewVoice) this.stop(this.previewVoice)
    const voice = this.play(effect)
    this.previewVoice = voice
    if (voice && effect === 'scratch') {
      voice.gain.gain.setTargetAtTime(0, context.currentTime + 0.78, 0.045)
      voice.source.stop(context.currentTime + 1)
    }
    if (voice && effect === 'crackle') {
      voice.gain.gain.setTargetAtTime(0, context.currentTime + 1.65, 0.09)
      voice.source.stop(context.currentTime + 2.1)
    }
  }

  private stop(voice: Voice, fade = 0) {
    const now = this.context!.currentTime
    const gain = voice.gain.gain
    gain.cancelScheduledValues(now)
    if (fade) {
      gain.setTargetAtTime(0, now, fade / 5)
    } else {
      gain.setValueAtTime(0, now)
    }
    voice.source.stop(now + fade)
  }

  setGroove(contact: boolean) {
    this.groove = contact
    this.syncCrackle()
  }

  private syncCrackle() {
    const level = this.settings.volumes.crackle / 100
    if (!this.groove || !level || !this.settings.enabled) {
      if (this.crackleVoice) this.stop(this.crackleVoice, 0.13)
      this.crackleVoice = undefined
      return
    }
    this.crackleVoice ??= this.play('crackle', true)
    if (this.crackleVoice) {
      this.crackleVoice.gain.gain.setTargetAtTime(level, this.context!.currentTime, 0.10)
    }
  }

  scratch(degreesPerSecond: number) {
    const strength = Math.min(1, degreesPerSecond / 135)
    const level = this.settings.volumes.scratch / 100 * Math.sqrt(strength)
    if (strength < 0.015 || !level || !this.settings.enabled) return
    this.scratchVoice ??= this.play('scratch', true, level)
    const voice = this.scratchVoice
    if (!voice) return
    const now = this.context!.currentTime
    voice.gain.gain.setTargetAtTime(level, now, 0.015)
    voice.source.playbackRate.setTargetAtTime(0.72 + 0.72 * strength, now, 0.025)
    window.clearTimeout(this.scratchTimeout)
    this.scratchTimeout = window.setTimeout(() => {
      voice.gain.gain.setTargetAtTime(0, this.context!.currentTime, 0.017)
    }, 65)
  }

  stopScratch() {
    window.clearTimeout(this.scratchTimeout)
    if (this.scratchVoice) this.stop(this.scratchVoice)
    this.scratchVoice = undefined
  }

  silence() {
    this.settingsVersion++
    this.stopScratch()
    for (const voice of this.voices) this.stop(voice)
    this.previewVoice = undefined
    this.crackleVoice = undefined
  }

  dispose() {
    this.silence()
    this.voices.clear()
    this.buffers.clear()
    this.output?.disconnect()
    if (this.context) void this.context.close().catch(() => {})
    this.context = undefined
  }
}
