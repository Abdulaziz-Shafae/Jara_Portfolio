import { expect, type Page } from '@playwright/test'

export const tonearmPivot = { x: 497.026546, y: 61.423108 }
const sourceTip = { x: 352.98 - tonearmPivot.x, y: 316.46 - tonearmPivot.y }
export const artworkRatio = Math.hypot(498 - tonearmPivot.x, 367.69 - tonearmPivot.y) / Math.hypot(sourceTip.x, sourceTip.y)
export const needle = { x: sourceTip.x * artworkRatio, y: sourceTip.y * artworkRatio }

export async function observeRigidTonearm(page: Page) {
  const art = page.locator('.tonearm img')
  await art.evaluate(image => {
    const arm = image.closest('.tonearm')!
    const parts = [arm, image.parentElement!, image]
    const dimensions = [image.clientWidth, image.clientHeight]
    function sample() {
      for (const part of parts) {
        const style = getComputedStyle(part)
        const matrix = new DOMMatrix(style.transform)
        const scale = [Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)]
        if (scale.some(axis => Math.abs(axis - 1) > .0001) ||
            (style.scale !== 'none' && style.scale.split(' ').some(axis => Number(axis) !== 1))) {
          image.setAttribute('data-rigidity-error', 'transform scaled the arm')
        }
      }
      if (image.clientWidth !== dimensions[0] || image.clientHeight !== dimensions[1]) {
        image.setAttribute('data-rigidity-error', 'artwork dimensions changed')
      }
      requestAnimationFrame(sample)
    }
    sample()
  })
  return async () => expect(await art.getAttribute('data-rigidity-error')).toBeNull()
}

export async function expectTonearmSeated(page: Page) {
  const alignment = () => page.locator('.deck').evaluate((deck, { pivot, ratio }) => {
    const arm = deck.querySelector<HTMLButtonElement>('.tonearm')!
    const pad = deck.querySelector('.arm-rest')!.getBoundingClientRect()
    const frame = deck.getBoundingClientRect()
    const style = getComputedStyle(arm)
    const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat)
    const pivotX = arm.offsetLeft + originX
    const pivotY = arm.offsetTop + originY
    const matrix = new DOMMatrix(style.transform)
    // Project the exposed stylus and the cartridge toe from the artwork onto the deck.
    const project = (x: number, y: number) => {
      const point = matrix.transformPoint(new DOMPoint(
        (pivot.x + (x - pivot.x) * ratio) * frame.width / 664 - pivotX,
        (pivot.y + (y - pivot.y) * ratio) * frame.height / 451 - pivotY,
      ))
      return { x: frame.x + pivotX + point.x, y: frame.y + pivotY + point.y }
    }
    const stylus = project(352.98, 316.46)
    const toe = project(356.74, 309.40)
    return Math.abs(stylus.x - (pad.left + pad.width / 2)) < pad.width * .18 &&
      Math.abs(stylus.y - (pad.top + pad.height / 2)) < pad.height * .18 &&
      toe.x > pad.left && toe.x < pad.right && toe.y > pad.top && toe.y < pad.bottom
  }, { pivot: tonearmPivot, ratio: artworkRatio })
  await expect.poll(alignment).toBe(true)
}
