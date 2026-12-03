import { useEffect, useId, useState } from 'react'

const presets = [
  { name: 'Silver White', value: '#EEEEEE' },
  { name: 'JARA Red', value: '#E52336' },
  { name: 'Electric Blue', value: '#3366FF' },
]
const sliders = [
  { key: 'radius', name: 'Glow radius', min: 40, max: 300, unit: 'px' },
  { key: 'brightness', name: 'Glow brightness', min: 0, max: 100, unit: '%' },
  { key: 'softness', name: 'Edge softness', min: 0, max: 100, unit: '%' },
  { key: 'bloom', name: 'Bloom intensity', min: 0, max: 100, unit: '%' },
] as const
const defaults = { radius: 130, brightness: 85, softness: 50, bloom: 30, color: presets[0].value }
const storageKey = 'jara.tattoo-glow'
const colorSliders = [
  { key: 'hue', name: 'Hue', max: 359, unit: '°' },
  { key: 'saturation', name: 'Saturation', max: 100, unit: '%' },
  { key: 'value', name: 'Color brightness', max: 100, unit: '%' },
] as const
type Hsb = Record<typeof colorSliders[number]['key'], number>

function hexToHsb(hex: string): Hsb {
  const [red, green, blue] = hex.slice(1).match(/../g)!.map(channel => parseInt(channel, 16) / 255)
  const max = Math.max(red, green, blue)
  const delta = max - Math.min(red, green, blue)
  let hue = 0
  if (delta) {
    if (max === red) hue = (green - blue) / delta
    else if (max === green) hue = 2 + (blue - red) / delta
    else hue = 4 + (red - green) / delta
  }
  return {
    hue: Math.round((hue * 60 + 360) % 360) % 360,
    saturation: max ? Math.round(100 * delta / max) : 0,
    value: Math.round(100 * max),
  }
}

function hsbToHex({ hue, saturation, value }: Hsb) {
  const chroma = value * saturation / 10000
  const sector = hue / 60
  const accent = chroma * (1 - Math.abs(sector % 2 - 1))
  const base = value / 100 - chroma
  const channels = [
    [chroma, accent, 0], [accent, chroma, 0], [0, chroma, accent],
    [0, accent, chroma], [accent, 0, chroma], [chroma, 0, accent],
  ][Math.floor(sector)]
  return '#' + channels.map(channel => Math.round((channel + base) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}

function normalizeHex(value: string) {
  const hex = value.trim().replace(/^#/, '').toUpperCase()
  if (/^[0-9A-F]{6}$/.test(hex)) return '#' + hex
  if (/^[0-9A-F]{3}$/.test(hex)) return '#' + hex.replace(/./g, digit => digit + digit)
  return null
}

function readSettings() {
  const settings = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!saved || typeof saved !== 'object') return settings
    for (const { key, min, max } of sliders) {
      if (Number.isInteger(saved[key]) && saved[key] >= min && saved[key] <= max) settings[key] = saved[key]
    }
    if (typeof saved.color === 'string') settings.color = normalizeHex(saved.color) ?? settings.color
  } catch {
    // Use defaults if storage is unavailable or the saved JSON is malformed.
  }
  return settings
}

export function useGlowSettings() {
  const [settings, setSettings] = useState(readSettings)
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings))
    } catch {
      // Settings still apply for the current visit.
    }
  }, [settings])
  return { settings, setSettings }
}

export function GlowSettings({ settings, setSettings }: ReturnType<typeof useGlowSettings>) {
  const [open, setOpen] = useState(false)
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  const [colorDraft, setColorDraft] = useState<{ hex: string; hsb: Hsb } | null>(null)
  const [status, setStatus] = useState('')
  const panelId = useId()
  const hexError = hexDraft !== null && normalizeHex(hexDraft) === null
  const hsb = colorDraft?.hex === settings.color ? colorDraft.hsb : hexToHsb(settings.color)

  function commitColor(color: string) {
    setHexDraft(null)
    setSettings(previous => ({ ...previous, color }))
  }

  function changeColor(color: string) {
    setColorDraft(null)
    commitColor(color)
  }

  function adjustColor(key: keyof Hsb, value: number) {
    const next = { ...hsb, [key]: value }
    const hex = hsbToHex(next)
    setColorDraft({ hex, hsb: next })
    commitColor(hex)
  }

  async function copySettings() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(settings, null, 2))
      setStatus('Settings copied.')
    } catch {
      setStatus('Clipboard unavailable.')
    }
  }

  return <div className="glow-experiment">
    <div className="glow-controls" role="group" aria-label="Experimental glow color">
      {presets.map(swatch => <button key={swatch.value} type="button" aria-label={swatch.name}
        title={swatch.name} aria-pressed={settings.color === swatch.value} onClick={() => changeColor(swatch.value)}>
        <span style={{ backgroundColor: swatch.value }} />
      </button>)}
      <button type="button" className="glow-gear" aria-label="Glow settings" aria-expanded={open} aria-controls={panelId}
        title="Glow settings" onClick={() => { setOpen(!open); setStatus('') }}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="m10 3-.6 2.4-2 .9-2.2-.9-2 3.4L5 10.5v3l-1.8 1.7 2 3.4 2.2-.9 2 .9.6 2.4h4l.6-2.4 2-.9 2.2.9 2-3.4-1.8-1.7v-3l1.8-1.7-2-3.4-2.2.9-2-.9L14 3z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    </div>
    <section id={panelId} className="glow-panel" aria-label="Glow settings" hidden={!open}>
      <div className="glow-ranges">
        {sliders.map(({ key, name, min, max, unit }) => <label key={key}>
          <span>{name}</span><output>{settings[key]}{unit}</output>
          <input aria-label={name} type="range" min={min} max={max} value={settings[key]}
            onChange={event => { const value = event.currentTarget.valueAsNumber; setSettings(previous => ({ ...previous, [key]: value })) }} />
        </label>)}
      </div>
      <div className="glow-fields">
        <label>Custom color <input aria-label="Custom color" type="color" value={settings.color.toLowerCase()}
          onChange={event => changeColor(event.currentTarget.value.toUpperCase())} /></label>
        <label>HEX <input aria-label="HEX" type="text" value={hexDraft ?? settings.color} spellCheck={false} autoComplete="off"
          aria-invalid={hexError} aria-describedby={hexError ? panelId + '-hex-error' : undefined}
          onChange={event => {
            const value = event.currentTarget.value
            setHexDraft(value)
            setColorDraft(null)
            const color = normalizeHex(value)
            if (color) setSettings(previous => ({ ...previous, color }))
          }}
          onBlur={() => { if (!hexError) setHexDraft(null) }} /></label>
      </div>
      <div className="glow-ranges glow-color-ranges">
        {colorSliders.map(({ key, name, max, unit }) => <label key={key}>
          <span>{name}</span><output>{hsb[key]}{unit}</output>
          <input aria-label={name} type="range" min={0} max={max} value={hsb[key]}
            onChange={event => adjustColor(key, event.currentTarget.valueAsNumber)} />
        </label>)}
      </div>
      {hexError && <p className="glow-error" id={panelId + '-hex-error'}>Enter a 3- or 6-digit HEX color.</p>}
      <div className="glow-actions">
        <button type="button" onClick={() => { setSettings(defaults); setHexDraft(null); setColorDraft(null); setStatus('') }}>Reset to Defaults</button>
        <button type="button" onClick={() => void copySettings()}>Copy Settings</button>
      </div>
      {status && <p role="status" className="glow-status">{status}</p>}
    </section>
  </div>
}
