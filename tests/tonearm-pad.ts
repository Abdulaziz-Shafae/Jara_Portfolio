import { expect, type Page } from '@playwright/test'

export async function expectTonearmSeated(page: Page) {
  const alignment = () => page.locator('.deck').evaluate(deck => {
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
      const point = matrix.transformPoint(new DOMPoint(x * frame.width / 664 - pivotX, y * frame.height / 451 - pivotY))
      return { x: frame.x + pivotX + point.x, y: frame.y + pivotY + point.y }
    }
    const stylus = project(352.98, 316.46)
    const toe = project(356.74, 309.40)
    return Math.abs(stylus.x - (pad.left + pad.width / 2)) < pad.width * .18 &&
      Math.abs(stylus.y - (pad.top + pad.height / 2)) < pad.height * .18 &&
      toe.x > pad.left && toe.x < pad.right && toe.y > pad.top && toe.y < pad.bottom
  })
  await expect.poll(alignment).toBe(true)
}
