// A decoded copy of the actual track feeds a bidirectional AudioWorklet cursor.
// The media element remains the source of truth for normal playback.
const processor = `class ScratchProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.data = null; this.cursor = 0; this.speed = 0; this.volume = .8;
    this.port.onmessage = e => { const m = e.data; if (m.data) this.data = m.data;
      if (m.cursor !== undefined) this.cursor = m.cursor;
      if (m.speed !== undefined) this.speed = m.speed;
      if (m.volume !== undefined) this.volume = m.volume; }; }
  process(_input, output) { const channels = output[0]; if (!this.data) return true;
    const length = this.data[0].length;
    for (let i = 0; i < channels[0].length; i++) {
      const index = Math.max(0, Math.min(length - 2, this.cursor)); const a = Math.floor(index), mix = index - a;
      for (let c = 0; c < channels.length; c++) { const source = this.data[Math.min(c, this.data.length - 1)];
        channels[c][i] = (source[a] * (1 - mix) + source[a + 1] * mix) * this.volume; }
      this.cursor = Math.max(0, Math.min(length - 2, this.cursor + this.speed)); }
    return true; }
} registerProcessor('jara-scratch', ScratchProcessor);`

export class DjScratch {
  private context?: AudioContext
  private node?: AudioWorkletNode
  private buffer?: AudioBuffer
  private source = ''
  async prepare(url: string) {
    if (this.source === url && this.buffer) return
    this.source = url
    this.buffer = undefined
    const response = await fetch(url, { mode: 'cors' })
    if (!response.ok) throw new Error('Audio source unavailable')
    const bytes = await response.arrayBuffer()
    this.context ??= new AudioContext()
    const decoded = await this.context.decodeAudioData(bytes)
    if (this.source !== url) return
    this.buffer = decoded
    if (!this.node) {
      const objectUrl = URL.createObjectURL(new Blob([processor], { type: 'text/javascript' }))
      try { await this.context.audioWorklet.addModule(objectUrl) } finally { URL.revokeObjectURL(objectUrl) }
      this.node = new AudioWorkletNode(this.context, 'jara-scratch', { outputChannelCount: [2] })
      this.node.connect(this.context.destination)
    }
    this.node.port.postMessage({ data: Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)) })
  }
  get ready() { return !!this.buffer && !!this.node }
  async start(time: number, volume: number) {
    if (!this.buffer || !this.node || !this.context) return false
    await this.context.resume()
    this.node.port.postMessage({ cursor: time * this.buffer.sampleRate, volume, speed: 0 })
    return true
  }
  move(time: number, speed: number, volume: number) {
    if (!this.buffer || !this.node) return
    this.node.port.postMessage({ cursor: time * this.buffer.sampleRate, speed, volume })
  }
  stop() { this.node?.port.postMessage({ speed: 0, volume: 0 }) }
  dispose() { this.node?.disconnect(); void this.context?.close() }
}
