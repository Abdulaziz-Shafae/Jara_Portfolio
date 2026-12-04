import { expect, test, type Page } from '@playwright/test'

const sliderNames = ['Glow radius', 'Glow brightness', 'Edge softness', 'Bloom intensity',
  'Hue', 'Saturation', 'Color brightness']

async function expectSettings(page: Page, hex: string, values: number[]) {
  await expect(page.getByRole('textbox', { name: 'HEX' })).toHaveValue(hex)
  await expect(page.locator('.tattoo-background')).toHaveCSS('--glow-color', hex)
  for (const [index, name] of sliderNames.entries()) {
    await expect(page.getByRole('slider', { name, exact: true })).toHaveValue(String(values[index]))
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/poc/tattoo-glow')
  await page.getByRole('button', { name: 'Glow settings' }).click()
})

test('ships all full presets and retains the original color swatches', async ({ page }) => {
  for (const preset of [
    { name: 'Ice Blue', hex: '#21C8D4', values: [150, 100, 100, 100, 184, 84, 83] },
    { name: 'Blood Red', hex: '#990F1D', values: [150, 100, 100, 100, 354, 90, 60] },
    { name: 'Pure White', hex: '#FFFFFF', values: [88, 67, 100, 75, 182, 0, 100] },
  ]) {
    const button = page.getByRole('button', { name: preset.name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expectSettings(page, preset.hex, preset.values)
  }
  for (const name of ['Silver White', 'JARA Red', 'Electric Blue']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Electric Blue' }).click()
  await expect(page.getByRole('textbox', { name: 'HEX' })).toHaveValue('#3366FF')
  await expect(page.getByRole('slider', { name: 'Glow radius' })).toHaveValue('88')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('creates, applies, renames, updates and deletes persisted snapshots', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const field = page.getByRole('textbox', { name: 'Preset name' })
  const fillSlider = (name: string, value: string) =>
    page.getByRole('slider', { name, exact: true }).fill(value)
  const first = [207, 61, 73, 82, 182, 0, 100]
  const updated = [207, 61, 73, 22, 213, 0, 100]

  await button('Pure White').click()
  for (const [index, value] of first.slice(0, 4).entries()) {
    await fillSlider(sliderNames[index], String(value))
  }
  await button('+ Add Preset').click()
  await field.fill('  Studio white  ')
  await field.press('Enter')
  await expect(button('Studio white')).toHaveCount(1)
  await button('+ Add Preset').click()
  await field.fill('studio WHITE')
  await button('Save Preset').click()
  await expect(page.getByRole('alert')).toContainText('already exists')
  await button('Cancel').click()

  await button('Reset to Defaults').click()
  await expectSettings(page, '#EEEEEE', [130, 85, 50, 30, 0, 0, 93])
  await button('Studio white').click()
  await expectSettings(page, '#FFFFFF', first)
  await button('Rename Preset').click()
  await field.fill('Studio spotlight')
  await button('Save Preset').click()
  await expect(button('Studio white')).toHaveCount(0)
  await fillSlider('Bloom intensity', '22')
  await fillSlider('Hue', '213')
  await button('Update Preset').click()
  await button('Blood Red').click()
  await page.reload()
  await button('Glow settings').click()
  await button('Studio spotlight').click()
  await expectSettings(page, '#FFFFFF', updated)
  await button('Delete Preset').click()
  await expect(button('Studio spotlight')).toHaveCount(0)
  await expectSettings(page, '#FFFFFF', updated)
  await page.reload()
  await button('Glow settings').click()
  await expect(button('Studio spotlight')).toHaveCount(0)
  await expectSettings(page, '#FFFFFF', updated)
})
