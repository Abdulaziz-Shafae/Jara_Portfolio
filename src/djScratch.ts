// The selected song's decoded samples are read in both directions by an AudioWorklet.
// Normal playback remains on the shared media element.
const processor = `class ScratchProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.data = null; this.cursor = 0; this.target = 0; this.velocity = 0;
    this.gain = 0; this.targetGain = 0; this.active = false;
    this.port.onmessage = ({data:m}) => {
      if (m.data) { this.data = m.data; this.cursor = this.target = 0; }
      if (m.start !== undefined) { this.cursor = this.target = m.start; this.velocity = 0; this.active = true; }
      if (m.target !== undefined) { this.target = m.target; this.velocity = m.velocity; this.targetGain = m.gain; }
      if (m.stop) { this.active = false; this.velocity = 0; this.targetGain = 0; }
    };
  }
  process(_inputs, outputs) {
    const channels = outputs[0];
    if (!this.data || !channels?.length) return true;
    const end = this.data[0].length - 2;
    for (let i = 0; i < channels[0].length; i++) {
      const error = this.target - this.cursor;
      const correction = this.active ? Math.max(-3, Math.min(3, error * .0025)) : 0;
      const rate = this.active ? this.velocity + correction : 0;
      this.velocity *= .9992;
      this.gain += (this.targetGain * Math.min(1, Math.abs(rate)) - this.gain) * .015;
      const at = Math.max(0, Math.min(end, this.cursor));
      const base = Math.floor(at), fraction = at - base;
      for (let c = 0; c < channels.length; c++) {
        const source = this.data[Math.min(c, this.data.length - 1)];
        channels[c][i] = (source[base] * (1 - fraction) + source[base + 1] * fraction) * this.gain;
      }
      this.cursor = Math.max(0, Math.min(end, this.cursor + rate));
    }
    return true;
  }
} registerProcessor('jara-scratch', ScratchProcessor);`

export class DjScratch {
  private context?: AudioContext
  private node?: AudioWorkletNode
  private worklet?: Promise<void>
  private buffer?: AudioBuffer
  private source = ''
  private generation = 0

  async prepare(url: string) {
    if (this.source === url && this.buffer) return
    const generation = ++this.generation
    this.source = url
    this.buffer = undefined
    this.stop()
    // Use a separate cache key from the media element's no-CORS/range requests.
    const scratchUrl = new URL(url)
    scratchUrl.searchParams.set('jara-scratch', '1')
    const response = await fetch(scratchUrl, { mode: 'cors', cache: 'reload' })
    if (!response.ok) throw new Error('Audio source unavailable')
    const bytes = await response.arrayBuffer()
    this.context ??= new AudioContext()
    const decoded = await this.context.decodeAudioData(bytes)
    if (generation !== this.generation) return
    if (!this.worklet) {
      const objectUrl = URL.createObjectURL(new Blob([processor], { type: 'text/javascript' }))
      this.worklet = this.context.audioWorklet.addModule(objectUrl).catch(error => {
        this.worklet = undefined
        throw error
      }).finally(() => URL.revokeObjectURL(objectUrl))
    }
    await this.worklet
    if (generation !== this.generation) return
    if (!this.node) {
      this.node = new AudioWorkletNode(this.context, 'jara-scratch', { outputChannelCount: [2] })
      this.node.connect(this.context.destination)
    }
    this.buffer = decoded
    this.node.port.postMessage({ data: Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i)) })
  }

  get ready() { return !!this.buffer && !!this.node }
  async resume() {
    if (this.ready && this.context!.state !== 'running') await this.context!.resume()
  }
  async start(time: number) {
    if (!this.ready) return false
    this.node!.port.postMessage({ start: time * this.buffer!.sampleRate })
    await this.resume()
    return true
  }
  move(time: number, velocity: number, volume: number) {
    if (!this.ready) return
    this.node!.port.postMessage({ target: time * this.buffer!.sampleRate,
      velocity: Math.max(-4, Math.min(4, velocity)) * this.buffer!.sampleRate / this.context!.sampleRate,
      gain: volume })
  }
  stop() { this.node?.port.postMessage({ stop: true }) }
}
