import './lab-index.css'

const experiments = [
  {
    slug: 'vinyl-player',
    title: 'Vinyl Player',
    description: 'Swap records and cue the tonearm on an interactive turntable.',
  },
  {
    slug: 'tattoo-glow',
    title: 'Tattoo Glow',
    description: 'Move your pointer or touch the screen to light up JARA’s tattoo artwork.',
  },
  {
    slug: 'music-list-vinyl',
    title: 'Vinyl Selector',
    description: 'Browse the discography and spin a record to choose where to listen.',
  },
  {
    slug: 'tattoo-pattern',
    title: 'Infinite Tattoo Pattern',
    description: 'Zoom in and out through a seamless field of repeating tattoo motifs.',
  },
  {
    slug: 'press-magazine',
    title: 'Interactive Press Magazine',
    description: 'Realistic page curling, paper physics, and scroll-controlled magazine interaction.',
  },
  {
    slug: 'global-vinyl-player',
    title: 'Global Vinyl Player',
    description: 'Play a record on the turntable and take it with you as you explore the demo.',
  },
  {
    slug: 'global-dj-vinyl-player',
    title: 'Global DJ Vinyl Player',
    description: 'Take the DJ deck and its playback across the music, fashion, and press pages.',
  },
  {
    slug: 'dj-vinyl-player',
    title: 'DJ Vinyl Player',
    description: 'Scratch, seek, and perform on a single-deck vinyl controller.',
  },
]

export function LabIndex() {
  return (
    <main className="lab">
      <div className="lab-shell">
        <header className="lab-header">
          <p className="lab-wordmark">JARA<span>.</span></p>
          <p className="lab-meta">Development showcase</p>
        </header>

        <section aria-labelledby="lab-title">
          <div className="lab-intro">
            <h1 id="lab-title">Interactive Lab<span>.</span></h1>
            <p>Experiments in music, motion, and tattoo artwork.</p>
          </div>

          <div className="lab-grid">
            {experiments.map(({ slug, title, description }, index) => (
              <a
                key={slug}
                className="lab-card"
                href={'/poc/' + slug}
                aria-labelledby={slug + '-title'}
                aria-describedby={slug + '-description'}
              >
                <div className="lab-preview">
                  <img src={'/lab/' + (slug === 'dj-vinyl-player' ? 'vinyl-player' : slug === 'global-dj-vinyl-player' ? 'global-vinyl-player' : slug) + '.webp'} alt="" width="1120" height="630" decoding="async" />
                </div>
                <div className="lab-card-body">
                  <p className="lab-meta lab-number">POC {slug === 'global-dj-vinyl-player' ? '06.1' : slug === 'dj-vinyl-player' ? '07' : String(index + 1).padStart(2, '0')}</p>
                  <h2 id={slug + '-title'}>{title}</h2>
                  <p className="lab-description" id={slug + '-description'}>{description}</p>
                  <span className="lab-arrow" aria-hidden="true">↗</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}
