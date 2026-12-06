import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/geist-mono/400.css'
import { MusicSection } from './MusicSection'
import { FashionSection } from './FashionSection'
import { MusicListVinyl } from './MusicListVinyl'
import { TattooPattern } from './TattooPattern'
import { LabIndex } from './LabIndex'
import './style.css'

const route = location.pathname.replace(/\/$/, '')
if (!route) document.title = 'JARA — Interactive Lab'
const root = createRoot(document.getElementById('root')!)
if (route === '/poc/press-magazine') {
  void import('./press/PressMagazine').then(({ PressMagazine }) => root.render(<PressMagazine />))
} else if (/^\/poc\/global-vinyl-player(?:\/(?:music|fashion|press))?$/.test(route)) {
  void import('./GlobalVinylPage').then(({ GlobalVinylPage }) => root.render(<GlobalVinylPage />))
} else if (/^\/poc\/global-dj-vinyl-player(?:\/(?:music|fashion|press))?$/.test(route)) {
  void import('./GlobalDjVinylPage').then(({ GlobalDjVinylPage }) => root.render(<GlobalDjVinylPage />))
} else if (/^\/poc\/dj-vinyl-player(?:\/(?:fashion|press))?$/.test(route)) {
  void import('./DjVinylPage').then(({ DjVinylPage }) => root.render(<DjVinylPage />))
} else root.render(
  route === '/poc/vinyl-player'
    ? <MusicSection />
    : route === '/poc/tattoo-glow'
      ? <FashionSection />
      : route === '/poc/music-list-vinyl'
        ? <MusicListVinyl />
        : route === '/poc/tattoo-pattern'
          ? <TattooPattern />
          : <LabIndex />,
)
