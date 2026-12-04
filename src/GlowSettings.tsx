import { useEffect, useId, useRef, useState, type FormEvent } from 'react'

const colorPresets = [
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
const defaults = { radius: 130, brightness: 85, softness: 50, bloom: 30, color: colorPresets[0].value,
  hsb: { hue: 0, saturation: 0, value: 93 } }
const storageKey = 'jara.tattoo-glow'
const presetsStorageKey = 'jara.tattoo-glow.presets'
const colorSliders = [
  { key: 'hue', name: 'Hue', max: 359, unit: '°' },
  { key: 'saturation', name: 'Saturation', max: 100, unit: '%' },
  { key: 'value', name: 'Color brightness', max: 100, unit: '%' },
] as const
type Hsb = Record<typeof colorSliders[number]['key'], number>
type Settings = typeof defaults
type Preset = { name: string; settings: Settings }
type CustomPreset = Preset & { id: string }

const builtInPresets: Preset[] = [
  { name: 'Ice Blue', settings: { radius: 150, brightness: 100, softness: 100, bloom: 100,
    color: '#21C8D4', hsb: { hue: 184, saturation: 84, value: 83 } } },
  { name: 'Blood Red', settings: { radius: 150, brightness: 100, softness: 100, bloom: 100,
    color: '#990F1D', hsb: { hue: 354, saturation: 90, value: 60 } } },
  { name: 'Pure White', settings: { radius: 88, brightness: 67, softness: 100, bloom: 75,
    color: '#FFFFFF', hsb: { hue: 182, saturation: 0, value: 100 } } },
]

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

function restoreSettings(saved: Partial<Settings> | null) {
  const settings = { ...defaults }
  if (!saved || typeof saved !== 'object') return settings
  for (const { key, min, max } of sliders) {
    const value = saved[key]
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) settings[key] = value
  }
  const color = typeof saved.color === 'string' ? normalizeHex(saved.color) : null
  if (color) {
    settings.color = color
    const hsb = saved.hsb
    settings.hsb = hsb && colorSliders.every(({ key, max }) =>
      Number.isInteger(hsb[key]) && hsb[key] >= 0 && hsb[key] <= max) ? hsb : hexToHsb(color)
  }
  return settings
}

function readSettings() {
  try {
    return restoreSettings(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
  } catch {
    return defaults
  }
}

function readCustomPresets(): CustomPreset[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(presetsStorageKey) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter(preset => typeof preset?.id === 'string' &&
      typeof preset.name === 'string' && preset.name.trim() && preset.settings &&
      typeof preset.settings === 'object')
      .map(({ id, name, settings }) => ({ id, name, settings: restoreSettings(settings) }))
  } catch {
    return []
  }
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
  const [customPresets, setCustomPresets] = useState(readCustomPresets)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ id: string | null; name: string } | null>(null)
  const [nameError, setNameError] = useState('')
  const [status, setStatus] = useState('')
  const addButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const hexError = hexDraft !== null && normalizeHex(hexDraft) === null
  const { hsb, ...copyableSettings } = settings
  const selected = customPresets.find(preset => preset.id === selectedId)

  useEffect(() => {
    try {
      localStorage.setItem(presetsStorageKey, JSON.stringify(customPresets))
    } catch {
      // Presets remain available during the current visit.
    }
  }, [customPresets])

  function changeColor(color: string) {
    setHexDraft(null)
    setSettings(previous => ({ ...previous, color, hsb: hexToHsb(color) }))
  }

  function adjustColor(key: keyof Hsb, value: number) {
    setHexDraft(null)
    setSettings(previous => {
      const next = { ...previous.hsb, [key]: value }
      return { ...previous, color: hsbToHex(next), hsb: next }
    })
  }

  function closeEditor() {
    setEditor(null)
    setNameError('')
  }

  function savePreset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const name = editor.name.trim()
    if (!name) {
      setNameError('Enter a preset name.')
      return
    }
    if ([...colorPresets, ...builtInPresets, ...customPresets.filter(preset => preset.id !== editor.id)]
      .some(preset => preset.name.toLowerCase() === name.toLowerCase())) {
      setNameError('A preset with that name already exists.')
      return
    }
    if (editor.id) {
      setCustomPresets(previous => previous.map(preset => preset.id === editor.id ? { ...preset, name } : preset))
    } else {
      const id = crypto.randomUUID()
      setCustomPresets(previous => previous.some(preset => preset.name.toLowerCase() === name.toLowerCase())
        ? previous : [...previous, { id, name, settings }])
      setSelectedId(id)
    }
    closeEditor()
    addButton.current?.focus()
  }

  function applyPreset(preset: Preset, id: string) {
    setSettings(preset.settings)
    setSelectedId(id)
    setHexDraft(null)
    closeEditor()
  }

  function matchesSettings(preset: Preset) {
    const saved = preset.settings
    return saved.color === settings.color && sliders.every(({ key }) => saved[key] === settings[key]) &&
      colorSliders.every(({ key }) => saved.hsb[key] === hsb[key])
  }

  async function copySettings() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(copyableSettings, null, 2))
      setStatus('Settings copied.')
    } catch {
      setStatus('Clipboard unavailable.')
    }
  }

  return <div className="glow-experiment">
    <div className="glow-controls" role="group" aria-label="Experimental glow color">
      {colorPresets.map(swatch => <button key={swatch.value} type="button" aria-label={swatch.name}
        title={swatch.name} aria-pressed={settings.color === swatch.value} onClick={() => {
          setSelectedId(null)
          closeEditor()
          changeColor(swatch.value)
        }}>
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
            const color = normalizeHex(value)
            if (color) setSettings(previous => ({ ...previous, color, hsb: hexToHsb(color) }))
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
      <div className="glow-presets" role="group" aria-label="Glow presets">
        <div className="glow-preset-list">
          {[...builtInPresets.map(preset => ({ ...preset, id: preset.name })), ...customPresets].map(preset =>
            <button className="glow-preset" key={preset.id} type="button"
              aria-pressed={selectedId === preset.id && matchesSettings(preset)}
              onClick={() => applyPreset(preset, preset.id)}>
              <span className="glow-preset-color" style={{ backgroundColor: preset.settings.color }} aria-hidden="true" />
              <span>{preset.name}</span>
            </button>)}
        </div>
        <div className="glow-actions">
          <button type="button" ref={addButton} onClick={() => {
            if (editor?.id === null) return
            setNameError('')
            setEditor({ id: null, name: '' })
          }}>+ Add Preset</button>
          {selected && <>
            <button type="button" onClick={() => { setNameError(''); setEditor({ id: selected.id, name: selected.name }) }}>Rename Preset</button>
            <button type="button" onClick={() => setCustomPresets(previous => previous.map(preset =>
              preset.id === selected.id ? { ...preset, settings } : preset))}>Update Preset</button>
            <button type="button" onClick={() => {
              setCustomPresets(previous => previous.filter(preset => preset.id !== selected.id))
              setSelectedId(null)
              closeEditor()
              addButton.current?.focus()
            }}>Delete Preset</button>
          </>}
        </div>
        {editor && <form className="glow-preset-editor" onSubmit={savePreset}>
          <label>Preset name
            <input type="text" value={editor.name} autoFocus
              aria-invalid={Boolean(nameError)} aria-describedby={nameError ? panelId + '-name-error' : undefined}
              onChange={event => { setNameError(''); setEditor({ ...editor, name: event.currentTarget.value }) }} />
          </label>
          <div className="glow-actions">
            <button type="submit">Save Preset</button>
            <button type="button" onClick={() => { closeEditor(); addButton.current?.focus() }}>Cancel</button>
          </div>
          {nameError && <p className="glow-error" id={panelId + '-name-error'} role="alert">{nameError}</p>}
        </form>}
      </div>
      <div className="glow-actions">
        <button type="button" onClick={() => {
          setSettings(defaults)
          setHexDraft(null)
          setSelectedId(null)
          closeEditor()
          setStatus('')
        }}>Reset to Defaults</button>
        <button type="button" onClick={() => void copySettings()}>Copy Settings</button>
      </div>
      {status && <p role="status" className="glow-status">{status}</p>}
    </section>
  </div>
}
