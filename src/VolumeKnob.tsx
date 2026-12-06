import { useRef, type CSSProperties, type PointerEvent } from 'react'

export function VolumeKnob({ style, volume, onChange }: {
  style: CSSProperties; volume: number; onChange: (volume: number) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ id: number; angle: number | null; value: number }>(null)

  function pointerAngle(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - bounds.left - bounds.width / 2
    const y = event.clientY - bounds.top - bounds.height / 2
    if (Math.hypot(x, y) < Math.min(bounds.width, bounds.height) * 0.18) return null
    return Math.atan2(y, x)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current
    if (active?.id !== event.pointerId) return
    const angle = pointerAngle(event)
    if (angle === null) {
      active.angle = null
      return
    }
    if (active.angle === null) {
      active.angle = angle
      return
    }
    const difference = angle - active.angle
    const delta = Math.atan2(Math.sin(difference), Math.cos(difference)) * 180 / Math.PI
    active.angle = angle
    active.value = Math.max(0, Math.min(1, active.value + delta / 270))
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
        drag.current = { id: event.pointerId, angle: pointerAngle(event), value: volume }
      }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <span style={{ transform: `rotate(${-135 + volume * 270}deg)` }} />
    <input ref={input} aria-label="Volume knob" type="range" min="0" max="100" value={Math.round(volume * 100)}
      onChange={event => onChange(Number(event.currentTarget.value) / 100)} />
  </div>
}
