import { useLayoutEffect, useRef, type ComponentProps, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { asset } from './tracks'
import './dj-vinyl.css'

export function HardwareButton({ children, ...props }: ComponentProps<'button'>) {
  return <button type="button" {...props}><span className="dj-button-cap">{children}</span></button>
}

function DeckArtwork() {
  return (
    <picture className="dj-printed-art" aria-hidden="true">
      <img src={asset('dj-ink-r21.png')} alt="" draggable={false} />
    </picture>
  )
}

export function DeckFrame({ children, power }: { children: ReactNode; power: boolean }) {
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = frame.current!
    const update = (width: number) => element.style.setProperty('--deck-scale', String(width / 664))
    update(element.getBoundingClientRect().width)
    const observer = new ResizeObserver(([entry]) => update(entry.contentRect.width))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <div className="dj-deck-frame" ref={frame}>
    <div className="dj-deck" data-power={power}>
      <div className="dj-body" />
      <DeckArtwork />
      {children}
    </div>
  </div>
}

export function DeckPower({ power, onToggle }: { power: boolean; onToggle: () => void }) {
  return <div className="dj-power"><HardwareButton className="dj-round dj-power-button" aria-label="Power" aria-pressed={power} onClick={onToggle}>
      <svg className="dj-power-glyph" viewBox="0 -1.5 24 24" aria-hidden="true">
        <path d="M12 3v8M7.05 6.05a7 7 0 1 0 9.9 0" fill="none" stroke="currentColor" strokeWidth="2.15" strokeLinecap="round" />
      </svg>
    </HardwareButton><span>POWER</span></div>
}

export function DeckTempo({ tempo, onChange }: { tempo: number; onChange: (rate: number) => void }) {
  function dragTempo(event: PointerEvent<HTMLInputElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const fraction = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height))
    onChange((150 - Math.round(fraction * 100)) / 100)
  }

  return <div className="dj-tempo">
    <strong>TEMPO</strong>
    <div className="dj-fader" style={{ '--fader-position': (1.5 - tempo) * 100 + '%' } as CSSProperties}>
      <div className="dj-fader-handle" aria-hidden="true" />
      <input aria-label="Tempo" aria-valuetext={Math.round(tempo * 100) + '%'} type="range" min="50" max="150" value={Math.round(tempo * 100)}
        onPointerDown={event => {
          if (event.pointerType !== 'touch' || !event.isPrimary) return
          event.preventDefault()
          event.currentTarget.focus({ preventScroll: true })
          event.currentTarget.setPointerCapture(event.pointerId)
          dragTempo(event)
        }}
        onPointerMove={event => {
          if (event.pointerType === 'touch' && event.currentTarget.hasPointerCapture(event.pointerId)) dragTempo(event)
        }}
        onChange={event => onChange(Number(event.currentTarget.value) / 100)} />
    </div>
    <output aria-label="Playback speed">{Math.round(tempo * 100)}%</output>
    <HardwareButton className="dj-button dj-tempo-reset" aria-label="Tempo reset" data-normal={tempo === 1} onClick={() => onChange(1)}>
      <i aria-hidden="true" /> RESET
    </HardwareButton>
  </div>
}
