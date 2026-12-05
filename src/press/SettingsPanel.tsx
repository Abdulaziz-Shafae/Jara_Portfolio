import { useState } from 'react'
import { defaults, groups, normalize, readStorage, saveStorage } from './settings'
import type { NumericKey, Settings } from './settings'

export function SettingsPanel({ settings, setSettings, preview }: {
  settings: Settings
  setSettings: (settings: Settings) => void
  preview: () => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const [presets, setPresets] = useState<Record<string, Settings>>(() => readStorage('presets', {}))

  function save() {
    const key = name.trim()
    if (!key) return
    const updated = { ...presets, [key]: { ...settings } }
    saveStorage('presets', updated)
    setPresets(updated)
    setSelected(key)
    setName('')
    setMessage('Preset saved.')
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(settings, null, 2))
      setMessage('Settings copied.')
    } catch {
      setMessage('Clipboard unavailable. Select the settings JSON to copy it.')
    }
  }

  return <div className="press-tuning">
    <button className="press-utility press-gear" aria-label={open ? 'Hide physics settings' : 'Show physics settings'}
      aria-expanded={open} aria-controls="press-settings" onClick={() => setOpen(!open)}>⚙</button>
    {open && <aside id="press-settings" className="press-settings" aria-label="Physics settings">
      <h2>Physics settings</h2>
      <p>Simulation tuning values</p>
      {Object.entries(groups).map(([group, fields]) => <details key={group} open={group === 'Movement' ? true : undefined}>
        <summary>{group}</summary>
        {Object.entries(fields).map(([key, [label, , min, max, step]]) => {
          const field = key as NumericKey
          return <label key={key} className="press-slider">
            <span>{label}</span><output>{field === 'volume' ? Math.round(settings[field] * 100) + '%' : settings[field]}</output>
            <input type="range" value={settings[field]} min={min} max={max} step={step}
              aria-label={label} onChange={event => setSettings({ ...settings, [field]: event.target.valueAsNumber })} />
          </label>
        })}
        {group === 'Sound' && <div className="press-settings-actions">
          <label><input type="checkbox" checked={settings.sound} onChange={event => setSettings({ ...settings, sound: event.target.checked })} /> Paper sound</label>
          <button onClick={preview} disabled={!settings.sound}>Preview</button>
        </div>}
      </details>)}
      <div className="press-settings-actions">
        <input type="text" aria-label="Preset name" placeholder="Preset name" maxLength={48} value={name} onChange={event => setName(event.target.value)} />
        <button disabled={!name.trim()} onClick={save}>Save preset</button>
        <select aria-label="Saved presets" value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">Saved presets</option>
          {Object.keys(presets).map(key => <option key={key}>{key}</option>)}
        </select>
        <button disabled={!selected} onClick={() => { setSettings(normalize(presets[selected])); setMessage('Preset applied.') }}>Apply</button>
        <button onClick={() => { setSettings({ ...defaults }); setMessage('Defaults restored.') }}>Reset to Defaults</button>
        <button onClick={() => void copy()}>Copy Settings as JSON</button>
      </div>
      <p role="status">{message}</p>
      {message.startsWith('Clipboard unavailable') && <textarea aria-label="Settings JSON" readOnly value={JSON.stringify(settings, null, 2)} />}
    </aside>}
  </div>
}
