import { useEffect, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { BackToLab } from '../BackToLab'
import { articleLinks, pages } from './pages'
import { normalize, readStorage, saveStorage } from './settings'
import { SettingsPanel } from './SettingsPanel'
import { useMagazine } from './useMagazine'
import './press.css'

function format(number: number) { return String(number).padStart(2, '0') }

function contentsPress(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'touch' || !(event.target instanceof HTMLButtonElement)) return
  event.target.toggleAttribute('data-pressed', event.type === 'pointerdown')
}

export function PressMagazine() {
  const [settings, setSettings] = useState(() => normalize(readStorage('settings', null)))
  const magazine = useMagazine(settings)
  const { region, stage, canvas, exit, actions, view, stops } = magazine
  const { mobile, reduced, active, moving } = view
  const last = stops.length - 1
  const contents = stops.findIndex(stop => stop.includes(2))
  const current = stops[active]
  const start = active === 0
  const end = active === last
  const counter = start ? 'Cover' : end ? 'Back' : current.map(format).join('–')

  useEffect(() => {
    document.title = 'JARA in the Press — Interactive Lab'
  }, [])
  useEffect(() => saveStorage('settings', settings), [settings])

  function keyboard(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if ((event.target as HTMLElement).closest('.press-tuning')) return
    const commands: Record<string, () => void> = {
      ArrowLeft: () => actions.current?.step(-1),
      ArrowRight: () => actions.current?.step(1),
      Home: () => actions.current?.go(0),
      End: () => actions.current?.go(last),
    }
    const command = commands[event.key]
    if (command) { event.preventDefault(); command() }
  }

  const regionStyle = { '--press-travel': (mobile ? 245 : 320) * last / settings.sensitivity + 'px' } as CSSProperties
  const hotspot = (x: number, y: number, width: number, height: number) => ({
    left: x / 440 * 100 + '%', top: y / 590 * 100 + '%',
    width: width / 440 * 100 + '%', height: height / 590 * 100 + '%',
  })
  // The printed rules fall at 210, 237, …, 453 in the 440 × 590 artwork.
  const contentsRow = (row: number) => hotspot(25, 184 + row * 27, 390, 27)

  return <main className="press">
    <div aria-hidden="true" className="press-spacer" />
    <section ref={region} className="press-region" data-reduced={reduced}
      style={regionStyle} aria-labelledby="press-title" onKeyDown={keyboard}>
      <div className="press-sticky">
        <div className="press-top">
          <BackToLab />
          <a className="press-utility press-skip" href="#after-magazine" onClick={event => {
            event.preventDefault()
            actions.current?.skip()
          }}>Skip Magazine</a>
          <SettingsPanel settings={settings} setSettings={setSettings} preview={() => actions.current?.preview()} />
        </div>
        <h1 id="press-title">JARA IN THE PRESS</h1>
        <div ref={stage} className="press-stage" data-layout={mobile ? 'single' : 'spread'}
          data-side={mobile && current[0] !== 16 && current[0] % 2 ? 'right' : 'left'}
          data-state={start ? 'front' : end ? 'back' : 'open'} data-moving={moving}>
          <canvas ref={canvas} aria-hidden="true" />
          <div className="press-overlay">
            {[-1, 1].map(direction => <button key={direction}
              className={'press-edge ' + (direction < 0 ? 'press-left' : 'press-right')}
              aria-label={direction < 0 ? 'Turn backward' : start ? 'Open magazine' : 'Turn forward'}
              tabIndex={-1}
              hidden={direction < 0 ? start : end}
              onPointerDown={event => {
                delete event.currentTarget.dataset.dragged
                actions.current?.start(event, direction)
              }}
              onPointerMove={event => actions.current?.move(event)}
              onPointerUp={event => actions.current?.end(event)}
              onPointerCancel={event => actions.current?.end(event)}
              onClick={event => {
                if (!event.currentTarget.dataset.dragged) actions.current?.step(direction)
                delete event.currentTarget.dataset.dragged
              }} />)}
            {!moving && current.map((number, index) => {
              const page = pages.find(item => item.number === number)!
              const article = articleLinks[number]
              return <article key={number} className={'press-semantic press-slot-' + index}>
                <div className="press-sr">
                  <h2>{page.title}, page {number}</h2>
                  <p>{page.detail}</p>
                </div>
                {number === 2 && <nav aria-label="Contents"
                  onPointerDown={contentsPress} onPointerUp={contentsPress} onPointerCancel={contentsPress}>
                  {pages.slice(2, -1).map((item, row) => <button key={item.number} className="press-hotspot press-contents-row"
                    aria-label={item.title + ', page ' + item.number}
                    style={contentsRow(row)}
                    onClick={() => actions.current?.go(stops.findIndex(stop => stop.includes(item.number)))} />)}
                  <button className="press-hotspot press-contents-row" aria-label="Jamalouki, featured on the back cover"
                    style={contentsRow(pages.length - 3)}
                    onClick={() => actions.current?.go(last)} />
                </nav>}
                {number === 3 && <a className="press-hotspot" style={hotspot(220, 367, 167, 208)}
                  href="https://www.arabnews.com/the-six/6-arab-female-artists-to-keep-on-repeat-1821286"
                  target="_blank" rel="noopener noreferrer"
                  aria-label="Read 6 Arab female artists to keep on repeat (opens in a new tab)" />}
                {article && <a className={'press-hotspot press-article' + (article.printed === false ? ' press-added-link' : '')}
                  style={hotspot(article.x, article.y, 123, 30)}
                  href={article.url} target="_blank" rel="noopener noreferrer"
                  aria-label={'Read article on ' + page.title + ' (opens in a new tab)'}>
                  {article.printed === false ? 'Read article ↗' : null}
                </a>}
              </article>
            })}
          </div>
        </div>
        <nav className="press-controls" aria-label="Magazine navigation">
          <button aria-label="Front cover" disabled={start && !moving} onClick={() => actions.current?.go(0)}>↺</button>
          <button className="press-contents-control" aria-label="Table of Contents" title="Table of Contents"
            disabled={active === contents && !moving} onClick={() => actions.current?.go(contents)}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"
              stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M3 4.5h.5m-.5 4.5h.5m-.5 4.5h.5M7 4.5h8M7 9h8m-8 4.5h8" />
            </svg>
          </button>
          <button aria-label="Previous page" disabled={start && !moving} onClick={() => actions.current?.step(-1)}>‹</button>
          <output aria-live={moving ? 'off' : 'polite'}>{counter} / 16</output>
          <button aria-label="Next page" disabled={end && !moving} onClick={() => actions.current?.step(1)}>›</button>
          <button aria-label="Back cover" disabled={end && !moving} onClick={() => actions.current?.go(last)}>⇥</button>
        </nav>
      </div>
    </section>
    <div className="press-spacer" id="after-magazine" tabIndex={-1} ref={exit} aria-label="After the magazine" />
  </main>
}
