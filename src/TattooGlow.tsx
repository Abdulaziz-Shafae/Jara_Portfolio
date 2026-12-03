import { useEffect, useId, useRef } from 'react'
import type { CSSProperties, RefObject } from 'react'
import './tattoo-glow.css'

interface Props {
  surface: RefObject<HTMLElement | null>
  image: string
  color: string
  radius?: number
  intensity?: number
  fadeOutMs?: number
  trackingMs?: number
  diffusion?: number
  softness?: number
  sourceOpacity?: number
}

export function TattooGlow({ surface, image, color, radius = 130, intensity = 0.85,
  fadeOutMs = 400, trackingMs = 38, diffusion = 3, softness = 0.5, sourceOpacity = 1 }: Props) {
  const layer = useRef<HTMLDivElement>(null)
  const alphaFilter = useId()

  useEffect(() => {
    const section = surface.current!
    const glow = layer.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let frame = 0
    let last = 0
    let x = 0
    let y = 0
    let targetX = 0
    let targetY = 0
    let active = false
    let touch: number | null = null
    let touchFade = 0

    function stop() {
      cancelAnimationFrame(frame)
      frame = 0
      last = 0
    }

    function paint(now: number) {
      frame = 0
      const delta = last ? now - last : 16
      last = now
      const blend = reduced.matches || trackingMs <= 0 ? 1 : 1 - Math.exp(-delta / trackingMs)
      x += (targetX - x) * blend
      y += (targetY - y) * blend
      glow.style.setProperty('--glow-x', x + 'px')
      glow.style.setProperty('--glow-y', y + 'px')
      glow.dataset.active = String(active)
      if (Math.hypot(targetX - x, targetY - y) > 0.15) frame = requestAnimationFrame(paint)
      else last = 0
    }

    function point(event: PointerEvent) {
      if (!visible) return
      const rect = section.getBoundingClientRect()
      targetX = event.clientX - rect.left
      targetY = event.clientY - rect.top
      if (!active) {
        x = targetX
        y = targetY
      }
      active = true
      if (!frame) frame = requestAnimationFrame(paint)
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'touch' || event.pointerId === touch) point(event)
    }

    function down(event: PointerEvent) {
      if (event.pointerType !== 'touch' || !event.isPrimary) return
      clearTimeout(touchFade)
      touch = event.pointerId
      point(event)
    }

    function leave() {
      clearTimeout(touchFade)
      active = false
      glow.dataset.active = 'false'
      stop()
    }

    function endTouch(event: PointerEvent) {
      if (event.pointerId !== touch) return
      touch = null
      if (event.type === 'pointercancel' || reduced.matches) leave()
      else touchFade = window.setTimeout(leave, 100)
    }

    function pointerLeave(event: PointerEvent) {
      if (event.pointerType !== 'touch') leave()
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (!visible) {
        touch = null
        leave()
      }
    })
    observer.observe(section)
    section.addEventListener('pointerenter', move)
    section.addEventListener('pointermove', move, { passive: true })
    section.addEventListener('pointerleave', pointerLeave)
    section.addEventListener('pointerdown', down, { passive: true })
    section.addEventListener('pointerup', endTouch)
    section.addEventListener('pointercancel', endTouch)

    return () => {
      stop()
      clearTimeout(touchFade)
      observer.disconnect()
      section.removeEventListener('pointerenter', move)
      section.removeEventListener('pointermove', move)
      section.removeEventListener('pointerleave', pointerLeave)
      section.removeEventListener('pointerdown', down)
      section.removeEventListener('pointerup', endTouch)
      section.removeEventListener('pointercancel', endTouch)
    }
  }, [surface, trackingMs])

  const style = {
    '--tattoo-image': `url("${image}")`, '--glow-color': color, '--glow-radius': radius + 'px',
    '--glow-intensity': intensity, '--glow-fade': fadeOutMs + 'ms', '--glow-diffusion': diffusion + 'px',
    '--glow-stop-inner': (softness <= 0.5 ? 98 - 126 * softness : 70 * (1 - softness)) + '%',
    '--glow-stop-outer': (softness <= 0.5 ? 99 - 54 * softness : 72 - 54 * (softness - 0.5)) + '%',
    '--glow-shadow-opacity': Math.min(100, 100 * diffusion / 3) + '%',
  } as CSSProperties

  return <div className="tattoo-background" style={style} aria-hidden="true">
    <img className="tattoo-base" src={image} alt="" />
    {sourceOpacity < 1 && <svg width="0" height="0" className="tattoo-filter">
      <filter id={alphaFilter}>
        <feComponentTransfer><feFuncA type="linear" slope={1 / sourceOpacity} /></feComponentTransfer>
      </filter>
    </svg>}
    <div className="tattoo-glow" ref={layer}>
      <div className="tattoo-diffusion">
        <div className="tattoo-alpha" style={sourceOpacity < 1 ? { filter: `url("#${alphaFilter}")` } : undefined}>
          <div className="tattoo-strokes" />
        </div>
      </div>
    </div>
  </div>
}
