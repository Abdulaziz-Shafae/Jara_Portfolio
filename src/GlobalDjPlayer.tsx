import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Controls, time, type ControlsProps } from './Controls'
import { asset, displayTitle, listeningOrder, trackDurations, tracks } from './tracks'

type Presentation = 'inline' | 'mini' | 'expanded'

export function GlobalDjPlayer({ controls, continuous, onContinuous, onSelect, record }: {
  record: RefObject<HTMLDivElement | null>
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
    previous.current = animate ? record.current!.getBoundingClientRect() : null
    record.current!.dataset.presentation = next
    current.current = next
    setPresentation(next)
  }

  useLayoutEffect(() => {
    const surface = record.current!
    const deck = surface.closest<HTMLElement>('.dj-deck')!
    const leavingPopup = deck.dataset.popupMotion === 'open' && presentation === 'mini'
    deck.dataset.popupMotion = presentation === 'expanded' ? 'open' : leavingPopup ? 'closing' : ''
    const interrupted = animation.current?.playState === 'running'
    animation.current?.cancel()
    const from = previous.current
    previous.current = null
    if (from && from.width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const to = surface.getBoundingClientRect()
      if (!to.width) return
      const distance = Math.hypot(from.left - to.left, from.top - to.top, from.width - to.width)
      const duration = presentation === 'expanded' ? 620 : 680
      animation.current = surface.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` },
        { transform: 'none' },
      ], {
        duration: interrupted ? Math.min(duration, Math.max(240, distance * 1.35)) : duration,
        easing: interrupted ? 'cubic-bezier(.24,.48,.32,1)' : 'cubic-bezier(.42,.12,.24,1)',
      })
      if (leavingPopup) animation.current.onfinish = () => { delete deck.dataset.popupMotion }
    } else if (leavingPopup) {
      delete deck.dataset.popupMotion
    }
    if (focusedByButton.current) {
      focusedByButton.current = false
      if (presentation === 'expanded') minimize.current?.focus({ preventScroll: true })
      if (presentation === 'mini') vinyl.current!.focus({ preventScroll: true })
    }
  }, [presentation])

  useLayoutEffect(() => {
    const element = dock.current!
    const anchor = element.closest('.left-column')!
    const deck = anchor.querySelector<HTMLElement>('.dj-deck')!
    function measure(animate = true) {
      const top = anchor.getBoundingClientRect().top
      const [width, height = 1] = getComputedStyle(deck).aspectRatio.split('/').map(Number)
      const bottom = top + anchor.clientWidth * height / width
      const visible = Math.min(bottom, innerHeight) - Math.max(top, 0)
      if (current.current === 'inline') {
        if (visible <= 14) present('mini', animate)
      } else if (visible >= Math.min(96, (bottom - top) / 2)) {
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
      if (event.target instanceof Node && !dock.current?.contains(event.target) && !record.current?.closest('.dj-deck')?.contains(event.target)) close(false)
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



