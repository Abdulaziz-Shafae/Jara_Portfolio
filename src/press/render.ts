import { pageAsset } from './pages'
import type { Settings } from './settings'

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const ease = (p: number) => p * p * (3 - 2 * p)
const ratio = 440 / 590
const strips = 64

type Sheet = { left?: number; right?: number }
function sides(pages: number[]): Sheet {
  if (pages.length === 2) return { left: pages[0], right: pages[1] }
  return pages[0] === 16 ? { left: 16 } : { right: pages[0] }
}

export function createRenderer(canvas: HTMLCanvasElement, redraw: () => void) {
  const ctx = canvas.getContext('2d', { alpha: true })!
  const textures = new Map<number, HTMLImageElement>()
  const decoded = new Set<HTMLImageElement>()
  const failed = new Set<number>()

  function load(number: number) {
    const existing = textures.get(number)
    if (existing) return existing
    const texture = new Image()
    textures.set(number, texture)
    texture.decoding = 'async'
    if (number === 1) texture.fetchPriority = 'high'
    texture.src = pageAsset(number)
    void texture.decode().then(() => {
      decoded.add(texture)
      redraw()
    }, () => {
      failed.add(number)
      redraw()
    })
    return texture
  }

  function prefetch(stops: number[][], position: number, radius = 1) {
    const first = Math.max(0, Math.floor(position) - radius)
    const last = Math.min(stops.length, Math.ceil(position) + radius + 1)
    stops.slice(first, last).flat().forEach(load)
  }

  async function preload(stops: number[][], from: number, to: number) {
    const numbers = stops.slice(Math.floor(Math.min(from, to)), Math.ceil(Math.max(from, to)) + 1).flat()
    await Promise.allSettled(numbers.map(number => load(number).decode()))
  }

  function paint(stops: number[][], mobile: boolean, progress: number, speed: number, grip: number, settings: Settings, time: number) {
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const pixelWidth = Math.round(width * dpr)
    const pixelHeight = Math.round(height * dpr)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const final = stops.length - 1
    const index = Math.min(final - 1, Math.floor(progress))
    const fraction = progress - index
    const turning = fraction > .00001 && fraction < .99999
    const active = stops[Math.round(progress)]
    const current = sides(stops[index])
    const next = sides(stops[index + 1])
    const spreadFactor = mobile ? 1 : 2
    const w = Math.min((width - (mobile ? 25 : 44)) / spreadFactor, (height - 23) * ratio, 440)
    const h = w / ratio
    const y = (height - h) / 2 - 3
    const cover = index === 0 || index === final - 1
    const centerOffset = (i: number) => i === 0 ? -w / 2 : i === final ? w / 2 : 0
    const spine = mobile ? (width - w) / 2 : width / 2 + mix(centerOffset(index), centerOffset(index + 1), ease(fraction))
    const leaf = (settings.thickness * settings.stack * w) / 440
    const physicalPage = mix(stops[index][0], stops[index + 1][0], fraction)
    const leftCount = (physicalPage - 1) / 2
    const rightCount = (16 - physicalPage) / 2
    const closed = !turning && (active[0] === 1 || active[0] === 16)
    const leftVisible = !mobile && (progress > .001 || active[0] === 16)
    const rightVisible = mobile || progress < final - .001

    function paperStack(x: number, count: number, direction: number) {
      if (count <= .02) return
      const depth = 1.1 + count * leaf * 1.8
      ctx.save()
      ctx.shadowColor = 'rgba(4,7,30,' + clamp(settings.shadow * .49) + ')'
      ctx.shadowBlur = (closed ? 16 : 12) * settings.softness * dpr
      ctx.shadowOffsetX = 4 * dpr
      ctx.shadowOffsetY = (7 + depth * .45) * dpr
      ctx.fillStyle = '#202535'
      ctx.beginPath()
      ctx.roundRect(x + direction * depth * .24, y + depth, w, h, 2)
      ctx.fill()
      ctx.restore()
      for (let i = Math.ceil(count); i >= 0; i--) {
        const z = 1 + Math.min(i, count) * leaf * 1.64
        const irregularity = Math.sin(i * 3.13 + direction) * leaf * .65
        ctx.fillStyle = i === Math.ceil(count) ? '#1a1b25' : i % 2 ? '#d8d1c3' : '#f2eee4'
        ctx.beginPath()
        ctx.roundRect(x + direction * (z * .36 + irregularity), y + z, w, h, 2)
        ctx.fill()
      }
    }

    function paper(number: number | undefined, x: number, direction: number) {
      if (!number) return
      const texture = load(number)
      ctx.save()
      ctx.beginPath()
      const corner = w / 44
      ctx.roundRect(x, y, w, h, direction === 1 ? [0, corner, corner, 0] : [corner, 0, 0, corner])
      ctx.clip()
      ctx.fillStyle = '#f6f3eb'
      ctx.fillRect(x, y, w, h)
      if (decoded.has(texture)) ctx.drawImage(texture, x, y, w, h)
      else {
        ctx.fillStyle = '#222'
        ctx.font = '14px sans-serif'
        ctx.fillText(failed.has(number) ? 'Artwork unavailable' : 'Loading artwork…', x + 18, y + 40)
      }
      const near = direction === 1 ? x : x + w
      const gutter = ctx.createLinearGradient(near, 0, near + direction * w * .13, 0)
      gutter.addColorStop(0, 'rgba(18,16,24,' + settings.gutter + ')')
      gutter.addColorStop(.42, 'rgba(18,16,24,' + settings.gutter * .18 + ')')
      gutter.addColorStop(1, 'transparent')
      ctx.fillStyle = gutter
      ctx.fillRect(x, y, w, h)
      const sheen = ctx.createLinearGradient(x, y, x + w * .65, y + h)
      const coated = number === 1 || number === 16 ? .17 : .075
      sheen.addColorStop(0, 'rgba(255,251,238,' + settings.reflection * coated + ')')
      sheen.addColorStop(.61, 'transparent')
      ctx.fillStyle = sheen
      ctx.fillRect(x, y, w, h)
      ctx.restore()
    }

    if (leftVisible && progress >= 1) paperStack(spine - w, leftCount, -1)
    if (rightVisible) paperStack(spine, mobile ? Math.max(leftCount, rightCount) : rightCount, 1)
    if (!turning) {
      if (mobile || active.length === 1) paper(active[0], mobile || active[0] === 1 ? spine : spine - w, active[0] === 16 ? -1 : 1)
      else {
        paper(active[0], spine - w, -1)
        paper(active[1], spine, 1)
      }
      return
    }

    const singleClosing = mobile && index === final - 1
    if (mobile) paper(stops[singleClosing ? index : index + 1][0], spine, 1)
    else {
      paper(current.left, spine - w, -1)
      paper(next.right, spine, 1)
    }

    const front = load(mobile ? stops[index][0] : current.right!)
    const reverse = load(mobile ? stops[index + 1][0] : next.left!)
    const arc = Math.sin(Math.PI * fraction)
    const bend = clamp(1.32 * settings.curl * (cover
      ? settings.coverFlexibility / settings.coverStiffness
      : settings.flexibility / settings.stiffness), .08, 2.25) * arc
    const angle = Math.PI * fraction
    const hinge = spine + (singleClosing ? w : 0)
    const originZ = leaf * mix(rightCount, leftCount, fraction) * .7 * arc
    const flutter = Math.sin(time * .031) * Math.min(Math.abs(speed), 2) * settings.flutter * (cover ? .002 : .011) * arc
    const tilt = clamp(grip, -1, 1) * arc * (cover ? .018 : .06)

    // Integrate along the sheet so its length stays constant as the tangent turns.
    const vertices = [{ x: hinge, y, scale: 1, z: originZ }]
    let x = 0
    let z = originZ
    for (let i = 1; i <= strips; i++) {
      const u = (i - .5) / strips
      const tangent = angle + bend * (u * u - .23) + flutter * Math.sin(u * 9)
      x += Math.cos(tangent) * w / strips
      z += Math.sin(tangent) * w / strips
      const scale = 1 + z / (w * 5.5)
      vertices.push({ x: hinge + x * scale, y: y - (scale - 1) * h / 2 + tilt * h * u * u, scale, z })
    }

    const edge = vertices[strips]
    const shadowLeft = mobile ? spine : current.left ? spine - w : spine
    const shadowRight = mobile || next.right ? spine + w : spine
    if (shadowRight > shadowLeft) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(shadowLeft, y, shadowRight - shadowLeft, h)
      ctx.clip()
      const cast = ctx.createLinearGradient(spine - w * (.13 + .24 * fraction) * settings.softness, 0, spine + w * (.22 + .4 * (1 - fraction)) * settings.softness, 0)
      cast.addColorStop(0, 'transparent')
      cast.addColorStop(.4, 'rgba(16,13,25,' + clamp(arc * settings.shadow * .41) + ')')
      cast.addColorStop(1, 'transparent')
      ctx.fillStyle = cast
      ctx.fillRect(shadowLeft, y, shadowRight - shadowLeft, h)
      ctx.restore()
    }

    // In single-page mode the moving sheet can curl into the left margin,
    // while the next page remains fixed at the reading position.
    if (!mobile || singleClosing || edge.x >= spine - w * .3) {
      const segments = Array.from({ length: strips }, (_, i) => i)
      segments.sort((a, b) => vertices[a].z + vertices[a + 1].z - vertices[b].z - vertices[b + 1].z)
      for (const i of segments) {
        const a = vertices[i]
        const b = vertices[i + 1]
        const dx = b.x - a.x
        if (Math.abs(dx) < .035) continue
        const backside = dx < 0
        const texture = backside ? reverse : front
        const width = Math.abs(dx)
        const overlap = Math.min(.8 / dpr, width * .35)
        const stripWidth = width + overlap
        const scale = (a.scale + b.scale) / 2
        const start = backside ? b : a
        const end = backside ? a : b
        const topSlope = (end.y - start.y) / width
        const bottomSlope = topSlope + (end.scale - start.scale) * h / width
        const bleed = 1 + Math.abs(a.scale - b.scale) * h / 2
        // Clip each projected quad separately. The silhouette of the whole
        // sheet can self-intersect when both sides of the fold face the viewer.
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(start.x, start.y)
        ctx.lineTo(end.x + overlap, end.y + topSlope * overlap)
        ctx.lineTo(end.x + overlap, end.y + h * end.scale + bottomSlope * overlap)
        ctx.lineTo(start.x, start.y + h * start.scale)
        ctx.closePath()
        ctx.clip()
        ctx.transform(1, topSlope, 0, scale, start.x, start.y)
        if (decoded.has(texture)) {
          const source = texture.naturalWidth / strips
          const column = backside ? strips - 1 - i : i
          ctx.drawImage(texture, source * column, 0, source, texture.naturalHeight, 0, -bleed, stripWidth, h + bleed * 2)
        } else {
          ctx.fillStyle = '#f5f0e7'
          ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        }
        const slope = dx / (w / strips)
        const reflected = Math.pow(Math.max(0, 1 - Math.abs(slope - .53)), 5) * settings.reflection * arc
        ctx.fillStyle = 'rgba(255,252,238,' + reflected + ')'
        ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        ctx.fillStyle = 'rgba(14,14,27,' + clamp((1 - Math.abs(slope)) * .24 * settings.shadow * arc) + ')'
        ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        ctx.restore()
      }
      ctx.strokeStyle = cover ? '#78716c' : '#e8e0d2'
      ctx.lineWidth = cover ? 1.25 : Math.max(.5, leaf)
      ctx.beginPath()
      ctx.moveTo(edge.x, edge.y)
      ctx.lineTo(edge.x, edge.y + h * edge.scale)
      ctx.stroke()
    }
  }

  return { paint, prefetch, preload }
}

export type Renderer = ReturnType<typeof createRenderer>
