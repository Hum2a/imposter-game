import { execFileSync } from 'node:child_process'
import type { Page } from '@playwright/test'

export const NOW = Date.parse('2026-01-05T12:00:00Z')
/** The four kinds of screen people play on. */
export const SURFACES = {
  phone: { width: 390, height: 844 },
  computer: { width: 1280, height: 800 },
  discord: { width: 820, height: 480 },
  tv: { width: 1920, height: 1080 },
}
export const SCREENS = ['landing', 'lobby', 'clue', 'clues', 'talk', 'vote', 'defence', 'guess', 'result'] as const

/** One fixed table per screen, made by the real game server code. */
export const stillTables = () =>
  JSON.parse(
    execFileSync(process.execPath, ['--experimental-strip-types', 'e2e/looks-tables.ts', String(NOW)], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  ) as Record<string, unknown>

/** Same time, same dice, nothing moving. */
export async function holdStill(page: Page, theme: string) {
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
}

/** Opens one screen, with a table that never changes and no server. */
export async function openStill(page: Page, screen: string, tables: Record<string, unknown>) {
  await page.routeWebSocket(/\/parties\/main\//, (ws) => {
    ws.onMessage(() => {})
    ws.send(JSON.stringify(tables[screen]))
  })
  await page.goto(screen === 'landing' ? '/?landing' : '/play')
  await page.locator(screen === 'landing' ? '#site-main' : '#game').waitFor()
  await page.evaluate(() => document.fonts.ready)
}
