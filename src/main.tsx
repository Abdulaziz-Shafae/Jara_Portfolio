import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/geist-mono/400.css'
import { MusicSection } from './MusicSection'
import { FashionSection } from './FashionSection'
import './style.css'

const route = location.pathname.replace(/\/$/, '')
createRoot(document.getElementById('root')!).render(
  route === '/poc/vinyl-player'
    ? <MusicSection />
    : route === '/poc/tattoo-glow'
      ? <FashionSection />
      : <main className="index"><h1>JARA</h1>
        <a href="/poc/vinyl-player">Interactive Vinyl Player ↗</a>
        <a href="/poc/tattoo-glow">Interactive Tattoo Glow ↗</a>
      </main>,
)
