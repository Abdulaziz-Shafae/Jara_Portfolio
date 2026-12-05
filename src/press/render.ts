import { pageAsset } from './pages'
import type { Settings } from './settings'

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const mix = (a: number, b: number, p: number) => a + (b - a) * p
const ease = (p: number) => p * p * (3 - 2 * p)
const ratio = 440 / 590
const strips = 64

type Sheet = { left?: number; right?: number }
type Stock = { x: number; count: number; page: number }
type Vertex = { x: number; y: number; scale: number; z: number }
const cornerRatio = (page: number) => page === 1 || page === 16 ? 1 / 33 : 1 / 38
function sides(pages: number[]): Sheet {
  if (pages.length === 2) return { left: pages[0], right: pages[1] }
  return pages[0] === 16 ? { left: 16 } : { right: pages[0] }
}

export function createRenderer(canvas: HTMLCanvasElement, stage: HTMLDivElement, redraw: () => void) {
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
    const width = stage.clientWidth
    const height = stage.clientHeight
    const canvasHeight = canvas.clientHeight
    if (width <= 44 || height <= 23 || !canvasHeight) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    const pixelWidth = Math.round(width * dpr)
    const pixelHeight = Math.round(canvasHeight * dpr)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, canvasHeight)
    // The canvas extends into the interface rows. Keep book geometry and
    // pointer coordinates anchored to the original stage.
    ctx.translate(0, (canvasHeight - height) / 2)

    const final = stops.length - 1
    const index = Math.min(final - 1, Math.floor(progress))
    const fraction = progress - index
    const turning = fraction > 0 && fraction < 1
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

    function outline(x: number, width: number, height: number, page: number) {
      const radius = w * cornerRatio(page)
      ctx.roundRect(x, y, width, height, page % 2 ? [0, radius, radius, 0] : [radius, 0, 0, radius])
    }

    function paperStack(stocks: Stock[]) {
      if (!stocks.length) return
      const bottom = y + h
      const inset = Math.min(w * .003, 1)
      const edges = stocks.map(stock => ({
        ...stock,
        depth: Math.min(w * .023, (closed ? 1.3 : .85) + stock.count * leaf * 1.14),
      }))
      // One contact shadow follows the whole book, including both sides of an open gutter.
      ctx.save()
      ctx.shadowColor = 'rgba(4,7,30,' + clamp(settings.shadow * .42) + ')'
      ctx.shadowBlur = (closed ? 13 : 10) * settings.softness * dpr
      ctx.shadowOffsetY = (closed ? 6 : 4) * dpr
      // Offset the source shape offscreen and bring only its shadow back.
      ctx.shadowOffsetX = (width + 24) * dpr
      ctx.translate(-width - 24, 0)
      ctx.fillStyle = '#514942'
      ctx.beginPath()
      const depth = Math.max(...edges.map(edge => edge.depth))
      const first = edges[0]
      const last = edges[edges.length - 1]
      const radius = w * cornerRatio(first.page)
      ctx.roundRect(first.x + inset, y, last.x + w - first.x - inset * 2, h + depth,
        [first.page % 2 ? 0 : radius, last.page % 2 ? radius : 0, last.page % 2 ? radius : 0, first.page % 2 ? 0 : radius])
      ctx.fill()
      ctx.restore()
      for (const edge of edges) {
        const depth = edge.depth
        const left = edge.x + (edge.page % 2 ? 0 : inset)
        const edgeWidth = w - inset
        ctx.save()
        ctx.beginPath()
        outline(left, edgeWidth, h + depth, edge.page)
        ctx.clip()
        const finish = ctx.createLinearGradient(0, bottom - radius, 0, bottom + depth)
        finish.addColorStop(0, '#b9ae9d')
        finish.addColorStop(.82, '#cfc5b4')
        finish.addColorStop(1, '#958875')
        ctx.fillStyle = finish
        ctx.fillRect(left, bottom - radius, edgeWidth, radius + depth)
        ctx.fillStyle = '#63574938'
        for (let line = 1; line <= Math.min(Math.floor(edge.count), Math.floor(depth)); line++) {
          ctx.fillRect(left, bottom + line * .9, edgeWidth, .32)
        }
        ctx.fillStyle = closed ? '#554a44' : '#8e806f'
        ctx.fillRect(left, bottom + depth - (closed ? .65 : .4), edgeWidth, closed ? .65 : .4)
        ctx.restore()
      }
    }

    function paper(number: number | undefined, x: number, direction: number) {
      if (!number) return
      const texture = load(number)
      ctx.save()
      ctx.beginPath()
      outline(x, w, h, number)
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

    if (!turning) {
      if (mobile || closed) {
        const number = active[0]
        const direction = number % 2 === 0 ? -1 : 1
        const x = !mobile && number === 16 ? spine - w : spine
        paperStack([{ x, count: Math.max(leftCount, rightCount), page: number }])
        paper(number, x, direction)
      } else {
        paperStack([{ x: spine - w, count: leftCount, page: active[0] }, { x: spine, count: rightCount, page: active[1] }])
        paper(active[0], spine - w, -1)
        paper(active[1], spine, 1)
      }
      return
    }

    const folded = mobile && stops[index][0] % 2 === 1
    if (mobile && !folded) {
      const backing = stops[index + 1][0]
      paperStack([{ x: spine, count: Math.max(leftCount, rightCount), page: backing }])
      paper(backing, spine, 1)
    } else if (!mobile) {
      const stocks: Stock[] = []
      if (current.left) stocks.push({ x: spine - w, count: leftCount, page: current.left })
      if (next.right) stocks.push({ x: spine, count: rightCount, page: next.right })
      paperStack(stocks)
      paper(current.left, spine - w, -1)
      paper(next.right, spine, 1)
    }

    const frontPage = mobile ? stops[index][0] : current.right!
    const reversePage = mobile ? stops[index + (folded ? 1 : -1)][0] : next.left!
    const front = load(frontPage)
    const reverse = load(reversePage)
    const corner = w * mix(cornerRatio(frontPage), cornerRatio(reversePage), ease(fraction))
    const arc = Math.sin(Math.PI * fraction)
    const bend = clamp(1.32 * settings.curl * (cover
      ? settings.coverFlexibility / settings.coverStiffness
      : settings.flexibility / settings.stiffness), .08, 2.25) * arc
    const bodyAngle = Math.PI * ease(fraction)
    const angle = folded ? bodyAngle : mobile ? Math.PI * (1 - fraction) : Math.PI * fraction
    const hinge = folded ? width / 2 - Math.cos(bodyAngle) * w / 2 : spine + (mobile ? w : 0)
    const originZ = leaf * mix(rightCount, leftCount, fraction) * .7 * arc
    const flutter = Math.sin(time * .031) * Math.min(Math.abs(speed), 2) * settings.flutter * (cover ? .002 : .011) * arc
    const tilt = clamp(grip, -1, 1) * arc * (cover ? .018 : .06)

    // Integrate along the sheet so its length stays constant as the tangent turns.
    const hingeZ = folded ? -Math.sin(bodyAngle) * w / 2 : 0
    function project(x: number, z: number, edge: number, gripTilt: number): Vertex {
      const scale = 1 + z / (w * 5.5)
      return {
        x: folded ? width / 2 + (hinge + x - width / 2) * scale : hinge + x * scale,
        y: y - (scale - 1) * h / 2 + gripTilt * h * edge * edge,
        scale, z,
      }
    }
    const vertices = [folded ? project(0, hingeZ, 0, 0) : { x: hinge, y, scale: 1, z: originZ }]
    let x = 0
    let z = hingeZ + (folded ? 0 : originZ)
    for (let i = 1; i <= strips; i++) {
      const u = (i - .5) / strips
      const curl = folded ? bend * (.28 + Math.abs(Math.cos(bodyAngle)) * .72) : bend
      const tangent = angle + curl * (u * u - .23) + flutter * Math.sin(u * 9)
      x += Math.cos(tangent) * w / strips
      z += Math.sin(tangent) * w / strips
      const edge = i / strips
      const lift = folded ? arc * edge * edge * w * (cover ? .035 : .075) : 0
      vertices.push(project(x, z + lift, mobile ? edge : u, tilt))
    }

    const shadowLeft = folded ? spine + w : mobile ? spine : current.left ? spine - w : spine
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

    if (folded) {
      const cos = Math.cos(bodyAngle)
      const sin = Math.sin(bodyAngle)
      const depth = Math.min(w * .032, 1.3 + Math.max(leftCount, rightCount) * leaf * 1.14)
      const face = (u: number, offset: number) => project(cos * w * u + sin * offset, hingeZ + sin * w * u - cos * offset, u, 0)
      const inner = [face(0, 0), face(1, 0)]
      const outer = [face(0, depth), face(1, depth)]
      const point = (vertex: Vertex, bottom: boolean) => ctx.lineTo(vertex.x, vertex.y + (bottom ? h * vertex.scale + depth * .22 : 0))
      ctx.save()
      ctx.shadowColor = 'rgba(4,7,30,' + clamp(settings.shadow * .4) + ')'
      ctx.shadowBlur = 11 * settings.softness * dpr
      ctx.shadowOffsetY = 5 * dpr
      ctx.fillStyle = '#786c60'
      ctx.beginPath()
      point(inner[0], false)
      point(outer[0], false)
      point(outer[0], true)
      point(outer[1], true)
      point(inner[1], true)
      point(inner[0], true)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
      const backing = load(stops[index + 2]?.[0] ?? frontPage)
      const underside = load(stops[index - 1]?.[0] ?? 16)
      const faceDepth = depth * ease(clamp(.5 - cos * 3))
      // The unbent block needs fewer texture slices than the flexible leaf.
      const body = Array.from({ length: 13 }, (_, i) => face(i / 12, faceDepth))
      drawSheet(body, backing, underside, 1, .14)
    }

    ctx.save()
    if (mobile && !folded) ctx.globalAlpha = 1 - ease(clamp((fraction - .82) / .18))
    drawSheet(vertices, front, reverse, mobile && !folded ? -1 : 1)
    ctx.restore()

    function drawSheet(vertices: Vertex[], front: HTMLImageElement, reverse: HTMLImageElement, orientation: number, shade = 0) {
      const count = vertices.length - 1
      const segments = Array.from({ length: count }, (_, i) => i)
      segments.sort((a, b) => vertices[a].z + vertices[a + 1].z - vertices[b].z - vertices[b + 1].z)
      for (const i of segments) {
        const a = vertices[i]
        const b = vertices[i + 1]
        const dx = b.x - a.x
        if (Math.abs(dx) < .035) continue
        const backside = dx < 0
        const texture = dx * orientation < 0 ? reverse : front
        const width = Math.abs(dx)
        const endColumn = backside ? i : i + 1
        const overlap = endColumn > 0 && endColumn < count ? Math.min(.7 / dpr, width * .25) : 0
        const stripWidth = width + overlap
        const scale = (a.scale + b.scale) / 2
        const start = backside ? b : a
        const end = backside ? a : b
        const topSlope = (end.y - start.y) / width
        const cornerSteps = (count - i - 1) * w / count < corner ? 12 : 1
        const bleed = 1 + Math.abs(a.scale - b.scale) * h / 2
        // Evaluate the rounded edge in sheet coordinates before mapping it to
        // the strip. Only the interior seam gets bleed, never the outer edge.
        function trace(t: number, bottom: boolean, first = false) {
          const column = backside ? i + 1 - t : i + t
          const radiusX = Math.max(0, corner - w * (1 - Math.min(count, column) / count))
          const scale = mix(start.scale, end.scale, t)
          const cut = (corner - Math.sqrt(Math.max(0, corner ** 2 - radiusX ** 2))) * scale
          const x = mix(start.x, end.x, t)
          const top = mix(start.y, end.y, t)
          const y = bottom ? top + h * scale - cut : top + cut
          if (first) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.save()
        ctx.beginPath()
        trace(0, false, true)
        for (let point = 1; point <= cornerSteps; point++) trace(point / cornerSteps, false)
        if (overlap) {
          trace(1 + overlap / width, false)
          trace(1 + overlap / width, true)
        }
        for (let point = cornerSteps; point >= 0; point--) trace(point / cornerSteps, true)
        ctx.closePath()
        ctx.clip()
        ctx.transform(1, topSlope, 0, scale, start.x, start.y)
        if (decoded.has(texture)) {
          const source = texture.naturalWidth / count
          const column = backside ? count - 1 - i : i
          ctx.drawImage(texture, source * column, 0, source * stripWidth / width, texture.naturalHeight, 0, -bleed, stripWidth, h + bleed * 2)
        } else {
          ctx.fillStyle = '#f5f0e7'
          ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        }
        const slope = dx / (w / count)
        const reflected = Math.pow(Math.max(0, 1 - Math.abs(slope - .53)), 5) * settings.reflection * arc
        ctx.fillStyle = 'rgba(255,252,238,' + reflected + ')'
        ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        ctx.fillStyle = 'rgba(14,14,27,' + clamp(shade * arc + (1 - Math.abs(slope)) * .24 * settings.shadow * arc) + ')'
        ctx.fillRect(0, -bleed, stripWidth, h + bleed * 2)
        ctx.restore()
      }
    }
  }

  return { paint, prefetch, preload }
}

export type Renderer = ReturnType<typeof createRenderer>
