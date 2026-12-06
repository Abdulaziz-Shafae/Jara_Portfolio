import { useEffect, type MouseEvent } from 'react'
import { BackToLab } from './BackToLab'
import { GlobalDjMusic } from './GlobalDjMusic'
import './global-vinyl.css'
import './global-dj-vinyl.css'

export const globalDjVinylPath = '/poc/global-dj-vinyl-player'
const sections = ['music', 'fashion', 'press'] as const

function scrollToRoute() {
  const section = location.pathname.slice(globalDjVinylPath.length + 1).replace(/\/$/, '')
  if (section) document.getElementById(section)?.scrollIntoView()
  else window.scrollTo(0, 0)
}

function navigate(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const path = event.currentTarget.pathname
  if (location.pathname !== path) history.pushState(null, '', path)
  scrollToRoute()
  const heading = document.getElementById(path.slice(globalDjVinylPath.length + 1) + '-title')
  heading?.focus({ preventScroll: true })
}

export function GlobalDjVinylPage() {
  useEffect(() => {
    document.title = 'JARA — Global Vinyl Player'
    const frame = requestAnimationFrame(scrollToRoute)
    addEventListener('popstate', scrollToRoute)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('popstate', scrollToRoute)
    }
  }, [])

  return <main className="global-vinyl-page">
    <header className="global-header">
      <BackToLab />
      <nav aria-label="Demo sections">{sections.map(section =>
        <a key={section} href={globalDjVinylPath + '/' + section} onClick={navigate}>{section}</a>)}</nav>
    </header>
    <section className="global-hero" aria-labelledby="global-title">
      <div>
        <p>JARA INTERACTIVE LAB / 06</p>
        <h1 id="global-title">Global Vinyl<br />Player<span>.</span></h1>
        <a href={globalDjVinylPath + '/music'} onClick={navigate}>Explore the records <span aria-hidden="true">↓</span></a>
      </div>
      <img src="/music/fc866.png" alt="DAWARAN cover artwork" width="480" height="480" />
    </section>
    <GlobalDjMusic />
    <section className="global-feature" id="fashion" aria-labelledby="fashion-title">
      <h2 id="fashion-title" tabIndex={-1}>FASHION<span>.</span></h2>
      <img src="/lab/tattoo-glow.webp" loading="lazy" alt="JARA tattoo artwork" width="1120" height="630" />
    </section>
    <section className="global-feature" id="press" aria-labelledby="press-title">
      <h2 id="press-title" tabIndex={-1}>PRESS<span>.</span></h2>
      <img src="/lab/press-magazine.webp" loading="lazy" alt="JARA interactive press magazine" width="1120" height="630" />
    </section>
    <footer className="global-footer">JARA<span>.</span> <a href={globalDjVinylPath} onClick={navigate}>Back to top ↑</a></footer>
  </main>
}
