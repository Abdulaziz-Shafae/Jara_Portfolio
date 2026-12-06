import { useRef, type CSSProperties, type PointerEvent } from 'react'

export function VolumeKnob({ style, volume, onChange }: {
  style: CSSProperties; volume: number; onChange: (volume: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; value: number; time: number }>(null)

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (active?.id !== event.pointerId) return
    const elapsed = Math.max(4, Math.min(32, event.timeStamp - active.time))
    const distance = (event.clientX - active.x) * 0.65 + active.y - event.clientY
    const limit = elapsed * 0.0012
    const delta = Math.max(-limit, Math.min(limit, distance / 240))
    active.value = Math.max(0, Math.min(1, active.value + delta))
    active.x = event.clientX
    active.y = event.clientY
    active.time = event.timeStamp
    onChange(active.value)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  return <div className="knob layer" style={style}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return
        event.preventDefault()
        input.current?.focus({ preventScroll: true })
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, value: volume, time: event.timeStamp }
      }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <span style={{ transform: `rotate(${-135 + volume * 270}deg)` }} />
    <input ref={input} aria-label="Volume knob" type="range" min="0" max="100" value={Math.round(volume * 100)}
      onChange={event => onChange(Number(event.currentTarget.value) / 100)} />
  </div>
}
