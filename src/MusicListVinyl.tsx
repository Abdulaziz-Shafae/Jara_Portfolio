import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { BackToLab } from './BackToLab'
import { chapters, musicListAsset, platforms, type MusicListTrack } from './musicListTracks'
import './music-list.css'

type Selection = {
  track: MusicListTrack
  trigger: HTMLButtonElement
  sleeve: HTMLElement
  record: HTMLElement
}

function openPlatformTab(href: string) {
  const tab = window.open(href, '_blank')
  if (!tab) return false
  // Keep a handle for blocked-popup detection and detach the opener before the URL loads.
  tab.opener = null
  return true
}

export function MusicListVinyl() {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const active = useRef<Selection | null>(null)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const close = useRef<(() => void) | null>(null)
  const choose = useRef<((link: HTMLAnchorElement, angle: number) => void) | null>(null)
  const retry = useRef<(() => void) | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [fallbackName, setFallbackName] = useState<string | null>(null)
  const choices = selection ? platforms.flatMap(platform => {
    const href = selection.track.links?.[platform.id]
    return href ? [{ ...platform, href }] : []
  }) : []

  function open(track: MusicListTrack, trigger: HTMLButtonElement) {
    if (active.current) return
    setFallbackName(null)
    const sleeve = trigger.closest('article')!.querySelector<HTMLElement>('.ml-sleeve')!
    active.current = { track, trigger, sleeve, record: sleeve.querySelector<HTMLElement>('.ml-record')! }
    setSelection(active.current)
  }

  useLayoutEffect(() => {
    if (!selection) return
    const { trigger, sleeve, record } = selection
    const row = sleeve.closest('article')!
    const popup = dialog.current!
    const discStage = stage.current!
    const platformControls = controls.current!
    const finishButton = closeButton.current!
    const logos = platformControls.querySelectorAll('.ml-platform')
    const icons = platformControls.querySelectorAll('.ml-platform img')
    const backdrop = popup.querySelector('.ml-backdrop')!
    const caption = popup.querySelector('.ml-caption')!
    const label = record.querySelector<HTMLElement>('.ml-label')!
    const status = popup.querySelector<HTMLElement>('.ml-platform-status')!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const scrollRoot = document.documentElement
    const priorOverflow = scrollRoot.style.overflow
    const discBounds = record.getBoundingClientRect()
    const sleeveBounds = sleeve.getBoundingClientRect()
    const width = discBounds.width
    const start = discBounds.left - sleeveBounds.left
    const resting = 40 / 160
    const travel = (93.48 - 40) / 160
    const canHover = matchMedia('(hover: hover)').matches
    const initialReveal = getComputedStyle(row).getPropertyValue('--ml-reveal')
    function syncTrack() {
      if (!canHover) return
      const offset = Number(gsap.getProperty(record, 'x')) / sleeve.clientWidth
      row.style.setProperty('--ml-reveal', String(gsap.utils.clamp(0, 1, (offset - resting) / travel)))
    }
    let closing = false
    let inFlight = false
    let rotation: gsap.core.Tween | undefined
    let hold: number | undefined
    let highlighted: HTMLAnchorElement | undefined
    const turn = { angle: 0 }
    const shortest = gsap.utils.wrap(-180, 180)
    function paintRotation() {
      const angle = turn.angle + 'deg'
      label.style.rotate = angle
      platformControls.style.setProperty('--ml-angle', angle)
    }

    function cancelNavigation() {
      window.clearTimeout(hold)
      rotation?.kill()
      highlighted?.removeAttribute('data-selected')
      retry.current = null
    }

    choose.current = (link, position) => {
      if (closing || popup.dataset.phase !== 'open' || highlighted === link) return
      highlighted?.removeAttribute('data-selected')
      retry.current = null
      setFallbackName(null)
      const href = link.href
      const delta = shortest(-position - turn.angle)
      const target = turn.angle + delta
      finishButton.focus({ preventScroll: true })
      platformControls.inert = true
      popup.dataset.phase = 'rotating'

      function holdPosition() {
        turn.angle = target
        paintRotation()
        highlighted = link
        link.dataset.selected = ''
        popup.dataset.phase = 'holding'
        hold = window.setTimeout(() => {
          if (closing || popup.dataset.phase !== 'holding') return
          if (!openPlatformTab(href)) {
            retry.current = () => {
              if (!retry.current || !openPlatformTab(href)) return
              retry.current = null
              finishButton.focus({ preventScroll: true })
              setFallbackName(null)
            }
            setFallbackName(link.textContent!.trim())
          }
          platformControls.inert = false
          popup.dataset.phase = 'open'
        }, 500)
      }

      if (reduced) {
        holdPosition()
      } else {
        rotation = gsap.to(turn, { angle: target, duration: 1.2, ease: 'power2.inOut',
          onUpdate: paintRotation, onComplete: holdPosition })
      }
    }

    function moveToStage(bounds: DOMRect) {
      const target = discStage.getBoundingClientRect()
      discStage.prepend(record)
      inFlight = true
      record.classList.add('ml-record-flight')
      gsap.set(record, {
        width: bounds.width, x: bounds.left - target.left, y: bounds.top - target.top, scale: 1,
      })
    }

    function returnToSleeve() {
      sleeve.prepend(record)
      record.classList.remove('ml-record-flight')
      gsap.set(record, { clearProps: 'all' })
    }

    scrollRoot.style.overflow = 'hidden'
    popup.showModal()
    finishButton.focus()
    record.inert = true
    platformControls.inert = true
    status.inert = false
    popup.dataset.phase = 'opening'
    gsap.set([backdrop, caption, status, ...logos], { opacity: 0 })
    if (icons.length && !reduced) gsap.set(icons, { scale: .82 })
    // Keep the current interpolated pose when the modal takes pointer hit testing.
    row.dataset.flight = ''
    row.style.setProperty('--ml-reveal', initialReveal)
    gsap.set(record, { x: start })
    const opening = gsap.timeline()
    let returning: gsap.core.Timeline | undefined
    opening.to(record, { x: sleeveBounds.width + 4, duration: reduced ? 0 : 0.27, ease: 'sine.inOut', onUpdate: syncTrack })
      .call(() => moveToStage(record.getBoundingClientRect()))
      .to(record, { x: 0, y: 0, scale: () => discStage.getBoundingClientRect().width / width,
        duration: reduced ? 0 : 0.73, ease: 'power2.inOut' }, 'flight')
      .to(backdrop, { opacity: 1, duration: reduced ? 0.12 : 0.65 }, 'flight')
      .call(() => { gsap.set(record, { clearProps: 'transform,width' }) })
      .to(caption, { opacity: 1, duration: reduced ? 0.1 : 0.2 }, 'platforms')
      .to([status, ...logos], { opacity: 1, duration: reduced ? 0.1 : 0.22,
        stagger: reduced ? 0 : 0.055, ease: 'power2.out' }, 'platforms')
      .call(() => {
        platformControls.inert = false
        popup.dataset.phase = 'open'
      })
    if (icons.length && !reduced) opening.to(icons, { scale: 1, duration: .22 }, 'platforms')

    close.current = () => {
      if (closing) return
      closing = true
      cancelNavigation()
      opening.kill()
      finishButton.focus()
      platformControls.inert = true
      status.inert = true
      popup.dataset.phase = 'closing'
      returning = gsap.timeline({ onComplete: () => setSelection(null) })
      returning.to([caption, status, ...logos], { opacity: 0, duration: reduced ? 0.08 : 0.16 }, 0)
      if (inFlight) {
        const current = record.getBoundingClientRect()
        const target = discStage.getBoundingClientRect()
        const home = sleeve.getBoundingClientRect()
        gsap.set(record, { width: current.width, x: current.left - target.left, y: current.top - target.top, scale: 1 })
        const homeWidth = sleeve.clientWidth * 0.925
        returning.to(record, {
          x: home.left + home.width + 4 - target.left,
          y: home.top + (home.height - homeWidth) / 2 - target.top,
          scale: homeWidth / current.width, duration: reduced ? 0 : 0.61, ease: 'power2.inOut',
        }, 'return')
          .to(backdrop, { opacity: 0, duration: reduced ? 0.1 : 0.56 }, 'return')
          .to(turn, { angle: turn.angle + shortest(-turn.angle), duration: reduced ? 0 : 0.61,
            ease: 'power2.inOut', onUpdate: paintRotation }, 'return')
          .call(() => {
            returnToSleeve()
            gsap.set(record, { x: sleeve.clientWidth + 4 })
          })
      }
      const returnsToHover = () => {
        const bounds = row.getBoundingClientRect()
        const point = pointer.current
        return Boolean(canHover && point &&
          point.x >= bounds.left && point.x < bounds.right && point.y >= bounds.top && point.y < bounds.bottom)
      }
      returning.to(record, { duration: reduced ? 0 : 0.34, ease: 'sine.inOut', onUpdate: syncTrack,
        x: () => sleeve.clientWidth * (resting + (returnsToHover() ? travel : 0)),
      })
    }

    return () => {
      opening.kill()
      returning?.kill()
      cancelNavigation()
      returnToSleeve()
      popup.close()
      record.inert = false
      delete row.dataset.flight
      row.style.removeProperty('--ml-reveal')
      label.style.removeProperty('rotate')
      platformControls.style.removeProperty('--ml-angle')
      popup.removeAttribute('data-phase')
      scrollRoot.style.overflow = priorOverflow
      active.current = null
      close.current = null
      choose.current = null
      trigger.focus({ preventScroll: true })
    }
  }, [selection])

  return <>
    <main className="music-list" onPointerMove={event => { pointer.current = { x: event.clientX, y: event.clientY } }}>
      <nav className="ml-nav" aria-label="Portfolio">
        <BackToLab />
        <span>JARA</span>
      </nav>
      <header className="ml-hero">
        <p className="ml-mono">04 CHAPTERS · 14 SONGS</p>
        <h1>ALL <span>MUSIC</span></h1>
        <div className="ml-hero-foot">
          <p>Directed, produced and creative-directed by Jara.</p>
          <div className="ml-actions">
            <span className="ml-mono">LISTEN ON</span>
            <a className="ml-pill" href="https://open.spotify.com/artist/4zr0ZwGKQPCPVGNOEAQ52U" target="_blank" rel="noopener noreferrer">Spotify ↗</a>
            <a className="ml-pill" href="https://music.apple.com/us/artist/jara/1597494161" target="_blank" rel="noopener noreferrer">Apple Music ↗</a>
            <a className="ml-pill" href="https://play.anghami.com/artist/8018803" target="_blank" rel="noopener noreferrer">Anghami ↗</a>
          </div>
        </div>
      </header>
      {chapters.map(({ heading, tracks }, chapter) => <section className="ml-chapter" key={heading}>
        <h2><span aria-hidden="true">0{chapter + 1}</span>{heading}</h2>
        {tracks.map(track => <article className="ml-row" key={track.title} aria-label={track.title}>
          <div className="ml-sleeve">
            <button type="button" className="ml-record" aria-label={'Play vinyl for ' + track.title}
              aria-haspopup="dialog" onClick={event => open(track, event.currentTarget)}>
              <img alt="" src={musicListAsset(track.record ?? (chapter === 0 ? '152d0.svg' : 'd8a51.svg'))} />
              <span className="ml-label">
                <img alt="" src={musicListAsset(track.cover)} loading="lazy" />
              </span>
            </button>
            {track.art && <img className="ml-underprint" src={musicListAsset(track.art)} alt="" />}
            <img className={track.roundedCover ? 'ml-cover ml-cover-rounded' : 'ml-cover'}
              src={musicListAsset(track.cover)} alt="" loading="lazy" />
            {track.star && <img className="ml-star" src={musicListAsset('b9e42.svg')} alt="" />}
          </div>
          <div className="ml-track">
            <h3 dir="auto" lang={track.language}>{track.title}</h3>
            {track.subtitle && <p dir="auto">{track.subtitle}</p>}
            {track.credit && <p>{track.credit}</p>}
          </div>
          <p className="ml-mono ml-year">{track.year}</p>
          <div className="ml-actions ml-row-actions">
            <button type="button" className="ml-pill ml-play" aria-haspopup="dialog"
              onClick={event => open(track, event.currentTarget)}>
              Play <img src={musicListAsset('f2ca3.svg')} alt="" />
            </button>
            {track.story && <span className="ml-pill ml-story" role="link" aria-disabled="true"
              title="Story link unavailable">Read the story ↗</span>}
          </div>
        </article>)}
      </section>)}
    </main>
    <dialog ref={dialog} className="ml-dialog" aria-labelledby="vinyl-title"
      onPointerMove={event => { pointer.current = { x: event.clientX, y: event.clientY } }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const first = closeButton.current!
        const actions = event.currentTarget.querySelectorAll<HTMLElement>('a[href]:not([inert] a), .ml-platform-retry:not([inert] button)')
        const last = actions[actions.length - 1] ?? first
        const current = document.activeElement
        if (event.shiftKey ? current === first : current === last) {
          event.preventDefault()
          const next = event.shiftKey ? last : first
          next.focus()
        }
      }}
      onCancel={event => { event.preventDefault(); close.current?.() }}>
      <div className="ml-backdrop" aria-hidden="true" onClick={() => close.current?.()} />
      <button type="button" className="ml-close" aria-label="Close platform selection" ref={closeButton}
        onClick={() => close.current?.()}>×</button>
      <div className="ml-disc-stage" ref={stage}>
        <div className="ml-platforms" ref={controls}>
          {choices.map((platform, index) => {
            const angle = index * 360 / choices.length
            const radians = angle * Math.PI / 180
            return <a key={platform.id} className="ml-platform" data-platform={platform.id}
              style={{ left: 50 + 33 * Math.sin(radians) + '%', top: 50 - 33 * Math.cos(radians) + '%' }}
              href={platform.href} target="_blank" rel="noopener noreferrer"
              onClick={event => { event.preventDefault(); choose.current?.(event.currentTarget, angle) }}
              onAuxClick={event => {
                if (event.button !== 1) return
                event.preventDefault()
                choose.current?.(event.currentTarget, angle)
              }}>
              <img src={musicListAsset(platform.icon)} alt="" />
              <span>{platform.name}</span>
            </a>
          })}
        </div>
        <h2 id="vinyl-title" className="ml-caption" dir="auto" lang={selection?.track.language}>{selection?.track.title}</h2>
        <div className="ml-platform-status" data-fallback={fallbackName ? '' : undefined} aria-live="polite">
          {fallbackName
            ? <button type="button" className="ml-pill ml-platform-retry" onClick={() => retry.current?.()}>
                Open {fallbackName} ↗
              </button>
            : choices.length === 0 && 'No verified listening links for this track.'}
        </div>
      </div>
    </dialog>
  </>
}
