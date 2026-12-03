import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/geist-mono/400.css'
import { MusicSection } from './MusicSection'
import { FashionSection } from './FashionSection'
import { MusicListVinyl } from './MusicListVinyl'
import { TattooPattern } from './TattooPattern'
import './style.css'

const route = location.pathname.replace(/\/$/, '')
createRoot(document.getElementById('root')!).render(
  route === '/poc/vinyl-player'
    ? <MusicSection />
    : route === '/poc/tattoo-glow'
      ? <FashionSection />
      : route === '/poc/music-list-vinyl'
        ? <MusicListVinyl />
        : route === '/poc/tattoo-pattern'
          ? <TattooPattern />
      : <main className="index"><h1>JARA</h1>
        <a href="/poc/vinyl-player">Interactive Vinyl Player ↗</a>
        <a href="/poc/tattoo-glow">Interactive Tattoo Glow ↗</a>
        <a href="/poc/music-list-vinyl">Interactive Vinyl Platform Popup ↗</a>
        <a href="/poc/tattoo-pattern">Infinite Tattoo Pattern ↗</a>
      </main>,
)
