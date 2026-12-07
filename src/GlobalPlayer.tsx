import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Controls, time, type ControlsProps } from './Controls'
import { asset, displayTitle, listeningOrder, trackDurations, tracks } from './tracks'

type Presentation = 'inline' | 'mini' | 'expanded'

function alignRecord(surface: HTMLDivElement, target: DOMRect) {
  surface.style.setProperty('--record-x', `${target.left}px`)
  surface.style.setProperty('--record-y', `${target.top}px`)
  surface.style.setProperty('--record-size', `${target.width}px`)
}

export function GlobalPlayer({ controls, continuous, onContinuous, onSelect, platterRecord }: {
  platterRecord?: RefObject<HTMLDivElement | null>
  controls: ControlsProps
  continuous: boolean
  onContinuous: (enabled: boolean) => void
  onSelect: (index: number) => void
}) {
  const [presentation, setPresentation] = useState<Presentation>('inline')
  const [listOpen, setListOpen] = useState(false)
  const dock = useRef<HTMLDivElement>(null)
  const vinyl = useRef<HTMLButtonElement>(null)
  const minimize = useRef<HTMLButtonElement>(null)
  const previous = useRef<DOMRect>(null)
  const animation = useRef<Animation>(null)
  const focusedByButton = useRef(false)
  const current = useRef<Presentation>('inline')

  function present(next: Presentation, animate = true) {
    if (current.current === next) return
    if (next !== 'expanded') setListOpen(false)
    if (next === 'expanded') dock.current!.style.setProperty('--dock-height', dock.current!.offsetHeight + 'px')
    const platter = platterRecord?.current
    if (next === 'expanded' && current.current === 'mini' && platter) {
      const visible = platter.getBoundingClientRect()
      if (visible.bottom < 0 || visible.top > innerHeight) {
        animation.current?.cancel()
        delete platter.dataset.travelling
        alignRecord(platter, vinyl.current!.getBoundingClientRect())
      }
    }
    previous.current = animate ? (platterRecord?.current ?? vinyl.current!).getBoundingClientRect() : null
    current.current = next
    setPresentation(next)
  }

  useLayoutEffect(() => {
    const record = vinyl.current!
    const platter = platterRecord?.current
    const interrupted = animation.current?.playState === 'running'
    animation.current?.cancel()
    if (platter) {
      delete platter.dataset.travelling
      platter.dataset.presentation = presentation
      alignRecord(platter, record.getBoundingClientRect())
    }
    const from = previous.current
    previous.current = null
    if (from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const surface = platter ?? record
      const to = surface.getBoundingClientRect()
      const duration = presentation === 'expanded' ? 620 : 680
      const distance = Math.hypot(from.left - to.left, from.top - to.top, from.width - to.width)
      const scale = platter && presentation === 'inline'
        ? Number(getComputedStyle(platter).getPropertyValue('--deck-scale')) || 1
        : 1
      if (platter) platter.dataset.travelling = 'true'
      animation.current = surface.animate([
        { transform: `translate(${(from.left - to.left) / scale}px, ${(from.top - to.top) / scale}px) scale(${from.width / to.width})` },
        { transform: 'none' },
      ], {
        duration: platter && interrupted ? Math.min(duration, Math.max(240, distance * 1.35)) : duration,
        easing: platter ? interrupted ? 'cubic-bezier(.24,.48,.32,1)' : 'cubic-bezier(.42,.12,.24,1)' : 'cubic-bezier(.22,.74,.25,1)',
      })
      if (platter) animation.current.onfinish = () => {
        delete platter.dataset.travelling
        if (presentation !== 'inline') alignRecord(platter, record.getBoundingClientRect())
      }
    }
    if (focusedByButton.current) {
      focusedByButton.current = false
      if (presentation === 'expanded') minimize.current?.focus({ preventScroll: true })
      if (presentation === 'mini') record.focus({ preventScroll: true })
    }
  }, [presentation])

  useLayoutEffect(() => {
    const element = dock.current!
    function measure(animate = true) {
      const platter = platterRecord?.current
      if (platter) {
        const bounds = platter.parentElement!.getBoundingClientRect()
        const visible = Math.min(bounds.bottom, innerHeight) - Math.max(bounds.top, 0)
        if (current.current === 'inline' && visible <= 14) present('mini', animate)
        else if (current.current !== 'inline' && visible >= Math.min(96, bounds.height / 2)) present('inline', animate)
        else if (current.current !== 'inline' && animation.current?.playState !== 'running') alignRecord(platter, vinyl.current!.getBoundingClientRect())
        return
      }
      const top = element.getBoundingClientRect().top + 24
      const bottom = top + 44
      if (current.current === 'inline') {
        if (bottom <= 14 || top >= innerHeight - 14) present('mini', animate)
      } else if (top >= 12 && bottom <= innerHeight - 12) {
        present('inline', animate)
      }
    }
    measure(false)
    let frame = 0
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        measure()
      })
    }
    const size = new ResizeObserver(schedule)
    size.observe(element)
    addEventListener('scroll', schedule, { passive: true })
    addEventListener('resize', schedule)
    return () => {
      size.disconnect()
      cancelAnimationFrame(frame)
      removeEventListener('scroll', schedule)
      removeEventListener('resize', schedule)
      animation.current?.cancel()
    }
  }, [])

  function close(restoreFocus: boolean) {
    focusedByButton.current = restoreFocus
    setListOpen(false)
    present('mini')
  }

  useEffect(() => {
    if (presentation !== 'expanded') return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !dock.current?.contains(event.target)) close(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close(true)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [presentation])

  const mini = presentation === 'mini'
  return <div className="global-player-dock" data-presentation={presentation} ref={dock}>
    <Controls {...controls} compact={mini}
      vinyl={<button className="mini global-vinyl" type="button" ref={vinyl}
        disabled={!mini} aria-hidden={!mini} aria-label="Open Now Playing" onClick={() => {
          focusedByButton.current = true
          present('expanded')
        }}>
        <span className="global-vinyl-face" data-playing={controls.playing}>
          {controls.track && <img className="mini-art" src={asset(controls.track.artwork)} alt="" />}
        </span>
        <span className="global-vinyl-light" />
      </button>}
      minimize={presentation === 'expanded' && <button className="global-minimize" type="button"
        aria-label="Minimize Now Playing" ref={minimize} onClick={() => close(true)}>−</button>}
      listOpen={listOpen && presentation === 'expanded'} onTrackList={presentation === 'expanded' ? () => setListOpen(open => !open) : undefined}
      extra={<div className="global-options" inert={mini}>
        <label className="continuous-playback"><input type="checkbox" checked={continuous}
          onChange={event => onContinuous(event.currentTarget.checked)} /> Continuous Playback</label>
        {presentation === 'expanded' && <div className="global-track-disclosure" data-open={listOpen} inert={!listOpen} aria-hidden={!listOpen}>
          <div className="global-track-clip">
            <ul id="global-vinyl-tracks" className="global-track-list" aria-label="Available tracks">
              {listeningOrder.map(index => {
                const track = tracks[index]
                const active = track === controls.track
                return <li key={track.title}><button type="button" aria-current={active ? 'true' : undefined}
                  aria-label={'Play ' + displayTitle(track)} disabled={controls.busy} onClick={() => onSelect(index)}>
                  <span className="global-track-art"><img src={asset(track.artwork)} alt="" /></span>
                  <span>{displayTitle(track)}</span>
                  <span>{time(active && controls.duration ? controls.duration : trackDurations[index])}</span>
                  <span aria-hidden="true">{active && controls.playing ? '▮▮' : '▶'}</span>
                </button></li>
              })}
            </ul>
          </div>
        </div>}
      </div>} />
  </div>
}

