import { execFileSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'

/**
 * One picture of every main screen, light and dark, on a phone, a computer and in Discord's panel.
 * Fonts differ between systems, so the saved pictures are Linux ones, compared in CI. See docs/LOOKS.md.
 */
test.skip(!process.env.LOOKS, 'has its own CI job')

const NOW = Date.parse('2026-01-05T12:00:00Z')
const SIZES = {
  phone: { width: 390, height: 844 },
  computer: { width: 1280, height: 800 },
  discord: { width: 820, height: 480 },
}
const SCREENS = ['landing', 'lobby', 'clue', 'clues', 'vote', 'result'] as const

let tables: Record<string, unknown> = {}
test.beforeAll(() => {
  tables = JSON.parse(
    execFileSync(process.execPath, ['--experimental-strip-types', 'e2e/looks-tables.ts', String(NOW)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  ) as typeof tables
})

/** Same time, same dice, nothing moving, and a table that never changes. */
async function holdStill(page: Page, theme: string, screen: string) {
  await page.clock.setFixedTime(NOW)
  await page.addInitScript((ui) => {
    localStorage.setItem('i18nextLng', 'en')
    localStorage.setItem('imposter-ui-theme', ui)
    localStorage.setItem('imposter_comfort', JSON.stringify({ motion: 'minimal' }))
    // No badge pop-up over the result.
    localStorage.setItem('imposter_badges_seen', JSON.stringify(['first_round']))
    let seed = 7
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  }, theme)
  await page.routeWebSocket(/\/parties\/main\//, (ws) => {
    ws.onMessage(() => {})
    ws.send(JSON.stringify(tables[screen]))
  })
}

for (const [size, viewport] of Object.entries(SIZES)) {
  for (const theme of ['light', 'dark']) {
    test(`${size}, ${theme}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      for (const screen of SCREENS) {
        await holdStill(page, theme, screen)
        await page.goto(screen === 'landing' ? '/?landing' : '/play')
        await expect(page.locator(screen === 'landing' ? '#site-main' : '#game')).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        await expect.soft(page).toHaveScreenshot(`${screen}-${size}-${theme}.png`, {
          fullPage: true,
          animations: 'disabled',
          // The lobby's little toys come from another package and pick their own words.
          mask: [page.locator('iframe')],
          maxDiffPixels: 150,
        })
      }
    })
  }
}
