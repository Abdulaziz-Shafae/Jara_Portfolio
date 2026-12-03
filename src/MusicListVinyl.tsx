import { useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { chapters, musicListAsset, platforms, type MusicListTrack } from './musicListTracks'
import './music-list.css'

type Selection = {
  track: MusicListTrack
  trigger: HTMLButtonElement
  sleeve: HTMLElement
  record: HTMLElement
}

export function MusicListVinyl() {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const controls = useRef<HTMLDivElement>(null)
  const active = useRef<Selection | null>(null)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const close = useRef<(() => void) | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)

  function open(track: MusicListTrack, trigger: HTMLButtonElement) {
    if (active.current) return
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
    const backdrop = popup.querySelector('.ml-backdrop')!
    const caption = popup.querySelector('.ml-caption')!
    const label = record.querySelector('.ml-label')!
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
    platformControls.inert = true
    popup.dataset.phase = 'opening'
    gsap.set([backdrop, caption, logos, label], { opacity: 0 })
    gsap.set(logos, { scale: 0.82 })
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
      .to(label, { opacity: 1, duration: reduced ? 0.1 : 0.38 }, reduced ? 'flight' : 'flight+=0.27')
      .call(() => { gsap.set(record, { clearProps: 'transform,width' }) })
      .to(caption, { opacity: 1, duration: reduced ? 0.1 : 0.2 }, 'platforms')
      .to(logos, { opacity: 1, scale: 1, duration: reduced ? 0.1 : 0.22,
        stagger: reduced ? 0 : 0.055, ease: 'power2.out' }, 'platforms')
      .call(() => {
        platformControls.inert = false
        popup.dataset.phase = 'open'
      })

    close.current = () => {
      if (closing) return
      closing = true
      opening.kill()
      finishButton.focus()
      platformControls.inert = true
      popup.dataset.phase = 'closing'
      returning = gsap.timeline({ onComplete: () => setSelection(null) })
      returning.to([caption, logos], { opacity: 0, duration: reduced ? 0.08 : 0.16 }, 0)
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
          .to(label, { opacity: 0, duration: reduced ? 0 : 0.34 }, 'return')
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
      returnToSleeve()
      popup.close()
      delete row.dataset.flight
      row.style.removeProperty('--ml-reveal')
      gsap.set(label, { clearProps: 'opacity' })
      popup.removeAttribute('data-phase')
      scrollRoot.style.overflow = priorOverflow
      active.current = null
      close.current = null
      trigger.focus({ preventScroll: true })
    }
  }, [selection])

  return <>
    <main className="music-list" onPointerMove={event => { pointer.current = { x: event.clientX, y: event.clientY } }}>
      <nav className="ml-nav" aria-label="Portfolio">
        <a className="ml-pill" href="/">← Back</a>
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
            <div className="ml-record" aria-hidden="true">
              <img alt="" src={musicListAsset(track.record ?? (chapter === 0 ? '152d0.svg' : 'd8a51.svg'))} />
              <div className="ml-label">
                <img alt="" src={musicListAsset(track.cover)} loading="lazy" />
              </div>
            </div>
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
        const lastPlatform = controls.current?.lastElementChild as HTMLElement | null
        const last = controls.current?.inert ? first : lastPlatform ?? first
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
          {platforms.map(platform => {
            const href = selection?.track.links?.[platform.id]
            const contents = <>
              <img src={musicListAsset(platform.icon)} alt="" />
              <span>{platform.name}</span>
              {!href && <small>Unavailable</small>}
            </>
            return href
              ? <a key={platform.id} className="ml-platform" data-platform={platform.id} href={href} target="_blank" rel="noopener noreferrer">{contents}</a>
              : <span key={platform.id} className="ml-platform" data-platform={platform.id} role="link" aria-disabled="true" tabIndex={0}>{contents}</span>
          })}
        </div>
        <h2 id="vinyl-title" className="ml-caption" dir="auto" lang={selection?.track.language}>{selection?.track.title}</h2>
      </div>
    </dialog>
  </>
}
