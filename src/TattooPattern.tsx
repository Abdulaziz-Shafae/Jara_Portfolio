import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BackToLab } from './BackToLab'
import './tattoo-pattern.css'

const tileUrl = '/tattoo-pattern/inf.png'
const minZoom = 10
const maxZoom = 300
const defaultZoom = 100
const zoomStep = 10

export function TattooPattern() {
  const [tile, setTile] = useState<{ width: number; height: number }>()
  const [tileFailed, setTileFailed] = useState(false)
  const [zoom, setZoom] = useState(defaultZoom)
  const [hidden, setHidden] = useState(false)
  const slider = useRef<HTMLInputElement>(null)
  const preview = useRef<HTMLElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    const image = new Image()
    image.onload = () => setTile({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => setTileFailed(true)
    image.src = tileUrl
    return () => {
      image.onload = null
      image.onerror = null
    }
  }, [])

  useLayoutEffect(() => {
    if (restoreFocus.current) {
      if (hidden) preview.current?.focus()
      else slider.current?.focus()
    }
  }, [hidden])

  function adjustZoom(amount: number) {
    setZoom(current => Math.max(minZoom, Math.min(maxZoom, current + amount)))
  }

  return (
    <main
      className="tattoo-pattern"
      aria-label="Infinite tattoo pattern"
      ref={preview}
      tabIndex={-1}
      onKeyDown={event => {
        if (event.key === 'Escape' && hidden) setHidden(false)
      }}
      onPointerUp={() => {
        if (hidden) setHidden(false)
      }}
    >
      {tile && (
        <div
          className="tattoo-pattern__surface"
          aria-hidden="true"
          style={{
            maskImage: `url(${tileUrl})`,
            maskSize: `${tile.width * zoom / 100}px ${tile.height * zoom / 100}px`,
          }}
        />
      )}
      {!hidden && <BackToLab />}
      {tileFailed && <p className="tattoo-pattern__status" role="status">The tattoo pattern image could not be loaded.</p>}
      {!hidden && (
        <section className="tattoo-pattern__controls" aria-label="Pattern controls">
          <div className="tattoo-pattern__zoom">
            <label htmlFor="tattoo-pattern-zoom">Zoom</label>
            <output htmlFor="tattoo-pattern-zoom">{zoom}%</output>
          </div>
          <input
            id="tattoo-pattern-zoom"
            ref={slider}
            type="range"
            min={minZoom}
            max={maxZoom}
            value={zoom}
            aria-valuetext={`${zoom}%`}
            onChange={event => setZoom(event.currentTarget.valueAsNumber)}
          />
          <div className="tattoo-pattern__actions">
            <button type="button" disabled={zoom === minZoom} onClick={() => adjustZoom(-zoomStep)}>Zoom Out</button>
            <button type="button" disabled={zoom === maxZoom} onClick={() => adjustZoom(zoomStep)}>Zoom In</button>
            <button type="button" onClick={() => setZoom(defaultZoom)}>Reset</button>
          </div>
          <button
            type="button"
            title="Tap the pattern or press Esc to show controls again"
            onClick={() => {
              restoreFocus.current = true
              setHidden(true)
            }}
          >
            Hide controls
          </button>
        </section>
      )}
    </main>
  )
}
