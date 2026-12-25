import { expect, test } from '@playwright/test'
import { holdStill, openStill, SCREENS, stillTables, SURFACES } from './still-page'

/**
 * One picture of every main screen, light and dark, on a phone, a computer, a television and in Discord's panel,
 * and one of every component in the gallery.
 * Fonts differ between systems, so the saved pictures are Linux ones, compared in CI. See docs/LOOKS.md.
 */
test.skip(!process.env.LOOKS, 'has its own CI job')

let tables: Record<string, unknown> = {}
test.beforeAll(() => {
  tables = stillTables()
})

const still = { animations: 'disabled', maxDiffPixels: 150 } as const

for (const [size, viewport] of Object.entries(SURFACES)) {
  for (const theme of ['light', 'dark']) {
    test(`${size}, ${theme}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      for (const screen of SCREENS) {
        await holdStill(page, theme)
        await openStill(page, screen, tables)
        await expect.soft(page).toHaveScreenshot(`${screen}-${size}-${theme}.png`, {
          ...still,
          fullPage: true,
          // The lobby's little toys come from another package and pick their own words.
          mask: [page.locator('iframe')],
        })
      }
    })
  }
}

test('high contrast', async ({ page }) => {
  await page.setViewportSize(SURFACES.computer)
  for (const theme of ['contrast-light', 'contrast-dark']) {
    await holdStill(page, theme)
    await openStill(page, 'clues', tables)
    await expect.soft(page).toHaveScreenshot(`clues-${theme}.png`, { ...still, fullPage: true })
  }
})

test('every component', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 })
  await holdStill(page, 'light')
  await page.goto('http://127.0.0.1:4174/gallery/')
  const pieces = page.locator('[data-piece]')
  await pieces.first().waitFor()
  await page.evaluate(() => document.fonts.ready)
  // Every piece starts on a whole pixel, so a new one above does not blur all the others.
  await pieces.evaluateAll((all) => {
    for (const piece of all as HTMLElement[]) {
      const top = piece.getBoundingClientRect().top + window.scrollY
      piece.style.marginTop = `${Math.ceil(top) - top}px`
    }
  })
  const names = await pieces.evaluateAll((all) => all.map((x) => x.getAttribute('data-piece')!))
  expect(names.length).toBeGreaterThan(40)
  for (const name of names) {
    // This one never stands still.
    if (name === 'FuzzyText') continue
    await expect.soft(page.locator(`[data-piece="${name}"]`)).toHaveScreenshot(`piece-${name}.png`, still)
  }
  const button = page.locator('[data-piece="Button"] button').first()
  await button.hover()
  await expect.soft(button).toHaveScreenshot('state-hover.png', still)
  await page.mouse.move(0, 0)
  await page.keyboard.press('Tab')
  await button.focus()
  const box = (await button.boundingBox())!
  await expect.soft(page).toHaveScreenshot('state-focus.png', { ...still, clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } })
})
