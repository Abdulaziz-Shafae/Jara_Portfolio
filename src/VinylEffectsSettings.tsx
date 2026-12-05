import { useId, useRef, useState } from 'react'
import { defaultEffects, effectKeys, effects } from './turntableEffects'
import type { Effect, EffectSettings } from './turntableEffects'
import './vinyl-effects.css'

interface Props {
  settings: EffectSettings
  onChange: (settings: EffectSettings) => void
  onPreview: (effect: Effect) => void
}

export function VinylEffectsSettings({ settings, onChange, onPreview }: Props) {
  const [open, setOpen] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [copyFallback, setCopyFallback] = useState('')
  const id = useId()
  const gear = useRef<HTMLButtonElement>(null)

  async function copySettings() {
    const json = JSON.stringify(settings, null, 2)
    try {
      await navigator.clipboard.writeText(json)
      setCopyFallback('')
      setCopyStatus('Settings copied.')
    } catch {
      setCopyFallback(json)
      setCopyStatus('Select and copy the JSON below.')
    }
  }

  return <div className="vinyl-effects" onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      setOpen(false)
      gear.current?.focus()
    }
  }}>
    <button type="button" className="vinyl-effects-gear" ref={gear} aria-label="Sound effects settings"
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M10 3h4l.6 2.4 2 .9 2.2-1.2 2.1 3.6-1.8 1.7v2.3l1.8 1.7-2.1 3.6-2.2-1.2-2 .9L14 20h-4l-.6-2.3-2-.9-2.2 1.2-2.1-3.6 1.8-1.7v-2.3L3.1 8.7l2.1-3.6 2.2 1.2 2-.9Z" />
        <circle cx="12" cy="11.5" r="3" />
      </svg>
    </button>
    <section className="vinyl-effects-panel" id={id} aria-labelledby={id + '-label'} hidden={!open}>
      <h2 id={id + '-label'}>Sound effects</h2>
      <label className="vinyl-effects-master"><input type="checkbox" checked={settings.enabled}
        onChange={event => onChange({ ...settings, enabled: event.currentTarget.checked })} /> Enable sound effects</label>
      {effectKeys.map(key => <div className="vinyl-effect-row" key={key}>
        <label htmlFor={id + key}>{effects[key].label}</label>
        <span>{settings.volumes[key]}%</span>
        <input type="range" id={id + key} min="0" max="100" value={settings.volumes[key]}
          aria-valuetext={settings.volumes[key] + '%'} onChange={event => onChange({
            ...settings, volumes: { ...settings.volumes, [key]: Number(event.currentTarget.value) },
          })} />
        <button type="button" aria-label={'Preview ' + effects[key].label} disabled={!settings.enabled || settings.volumes[key] === 0}
          onClick={() => onPreview(key)}>Preview</button>
      </div>)}
      <div className="vinyl-effects-actions">
        <button type="button" onClick={() => { onChange(defaultEffects); setCopyFallback(''); setCopyStatus('Defaults restored.') }}>
          Reset to Defaults
        </button>
        <button type="button" onClick={() => void copySettings()}>Copy Settings as JSON</button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
      {copyFallback && <textarea aria-label="Sound effects settings JSON" readOnly value={copyFallback} onFocus={event => event.currentTarget.select()} />}
    </section>
  </div>
}
