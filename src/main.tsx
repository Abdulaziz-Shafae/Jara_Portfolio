import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/geist-mono/400.css'
import { MusicSection } from './MusicSection'
import './style.css'

createRoot(document.getElementById('root')!).render(
  location.pathname.replace(/\/$/, '') === '/poc/vinyl-player'
    ? <MusicSection />
    : <main className="index"><h1>JARA</h1><a href="/poc/vinyl-player">Interactive Vinyl Player ↗</a></main>,
)
