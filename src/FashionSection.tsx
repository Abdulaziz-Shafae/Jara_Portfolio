import { useRef, useState } from 'react'
import { TattooGlow } from './TattooGlow'
import './fashion.css'

const colors = [
  { name: 'Silver White', value: '#EEEEEE' },
  { name: 'JARA Red', value: '#E52336' },
  { name: 'Electric Blue', value: '#3366FF' },
]

const products = [
  { file: 'ec1ea.png', alt: 'Model in black streetwear seated on a red bench' },
  { file: '89aaa.png', alt: 'Model in a black jacket beside a turquoise car' },
  { file: 'ce9ed.png', alt: 'Model in a yellow jacket overlooking a canyon' },
  { file: '80b0f.png', alt: 'Model in a light jacket and wide-leg jeans' },
]

export function FashionSection() {
  const section = useRef<HTMLElement>(null)
  const [color, setColor] = useState(colors[0].value)

  return <main>
    <div className="glow-controls" role="group" aria-label="Experimental glow color">
      {colors.map(swatch => <button key={swatch.value} type="button" aria-label={swatch.name}
        title={swatch.name} aria-pressed={color === swatch.value} onClick={() => setColor(swatch.value)}>
        <span style={{ backgroundColor: swatch.value }} />
      </button>)}
    </div>
    <section ref={section} className="fashion" aria-labelledby="fashion-title">
      <TattooGlow surface={section} image="/fashion/41c1a.png" color={color} sourceOpacity={0.1} />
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
