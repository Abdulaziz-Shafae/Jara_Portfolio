import { useRef } from 'react'
import { GlowSettings, useGlowSettings } from './GlowSettings'
import { TattooGlow } from './TattooGlow'
import './fashion.css'

const products = [
  { file: 'ec1ea.png', alt: 'Model in black streetwear seated on a red bench' },
  { file: '89aaa.png', alt: 'Model in a black jacket beside a turquoise car' },
  { file: 'ce9ed.png', alt: 'Model in a yellow jacket overlooking a canyon' },
  { file: '80b0f.png', alt: 'Model in a light jacket and wide-leg jeans' },
]

export function FashionSection() {
  const section = useRef<HTMLElement>(null)
  const controls = useGlowSettings()
  const { color, radius, brightness, softness, bloom } = controls.settings

  return <main>
    <GlowSettings {...controls} />
    <section ref={section} className="fashion" aria-labelledby="fashion-title">
      <TattooGlow surface={section} image="/fashion/41c1a.png" color={color} sourceOpacity={0.1}
        radius={radius} intensity={brightness / 100} softness={softness / 100} diffusion={bloom / 10} />
      <div className="fashion-content">
        <div className="section-label"><span>10</span><span>//</span><span>FASHION</span><hr /></div>
        <header className="fashion-heading">
          <h1 id="fashion-title">Fashion</h1>
          <p>A fashion label celebrating traditional fabrics from the Levant, Africa and the GCC.</p>
        </header>
        <div className="fashion-products">
          {products.map(product => <div key={product.file}><img src={'/fashion/' + product.file} alt={product.alt} /></div>)}
        </div>
      </div>
    </section>
    <footer className="footer"><a href="/">← POC index</a></footer>
  </main>
}
