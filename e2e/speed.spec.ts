import { expect, test, type Page } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'
import { countRenders, renders } from './render-count'

/** How long a slow phone takes to answer, on this computer slowed down four times. The limits are in docs/SPEED.md. */
const SEAT_MS = 6_000
const PRESS_MS = 300
/** Components drawn again when somebody else at the table presses one button. */
const DRAWN = 120

async function slowPhone(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.addInitScript(() => {
    window.localStorage.setItem('i18nextLng', 'en')
    const w = window as unknown as { presses: { what: string; ms: number }[] }
    w.presses = []
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEventTiming & { interactionId: number })[]) {
        if (e.interactionId) w.presses.push({ what: `${e.name} on ${(e.target as Element | null)?.textContent?.slice(0, 20) ?? 'something gone'}`, ms: e.duration })
      }
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit)
  })
}

test('a slow phone gets a seat quickly, and every press answers at once', async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-speed')
  await slowPhone(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/play')
  const game = page.locator('#game')
  const start = page.getByRole('button', { name: /Start game/i })
  await expect(start).toBeVisible({ timeout: 60_000 })
  const seat = await page.evaluate(() => performance.getEntriesByName('seat')[0]?.startTime ?? Infinity)
  test.info().annotations.push({ type: 'seat', description: `${Math.round(seat)} ms` })

  await page.getByRole('button', { name: 'Comfort' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  for (const n of [2, 3]) {
    await page.getByRole('button', { name: 'Add a bot' }).click()
    await expect(game.getByText(`Players (${n})`)).toBeVisible()
  }
  await start.click()
  await page.locator('#clue-input').click()
  await page.keyboard.type('orchard')
  await page.getByRole('button', { name: 'Submit clue' }).click()
  await page.waitForTimeout(500)

  const presses = await page.evaluate(() => (window as unknown as { presses: { what: string; ms: number }[] }).presses)
  const worst = presses.sort((a, b) => b.ms - a.ms).slice(0, 5)
  console.log(`seat ${Math.round(seat)} ms; slowest presses: ${worst.map((p) => `${p.what} ${p.ms}`).join(', ')}`)
  expect(presses.length).toBeGreaterThan(5)
  expect(seat).toBeLessThan(SEAT_MS)
  expect(worst[0]!.ms, JSON.stringify(worst)).toBeLessThanOrEqual(PRESS_MS)
})

test('one press by somebody else does not draw the whole table again', async ({ browser }) => {
  const [host, guest] = await Promise.all([browser.newPage(), browser.newPage()])
  const room = `e2e-renders-${Date.now()}`
  for (const [page, name] of [[host, 'ada'], [guest, 'bob']] as const) {
    await countRenders(page)
    await page.addInitScript(([r, n]) => {
      sessionStorage.setItem('imposter-mock-room', r!)
      sessionStorage.setItem('imposter-mock-player', n!)
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('imposter-comfort', '{"motion":"minimal"}')
    }, [room, name])
  }
  await host.goto('/play')
  await expect(host.getByRole('button', { name: /Start game/i })).toBeVisible({ timeout: 60_000 })
  await guest.goto('/play')
  await expect(host.locator('#game').getByText('Players (2)')).toBeVisible({ timeout: 60_000 })
  await host.waitForTimeout(500)
  const before = await renders(host)
  await guest.getByRole('button', { name: /ready/i }).first().click()
  await expect(host.getByText('Everyone’s ready!')).toBeVisible()
  await host.waitForTimeout(500)
  const after = await renders(host)
  console.log(`drawn again: ${after.drawn - before.drawn} components in ${after.commits - before.commits} goes; ${before.drawn} so far`)
  expect(after.drawn - before.drawn).toBeGreaterThan(0)
  expect(after.drawn - before.drawn).toBeLessThanOrEqual(DRAWN)
  await Promise.all([host.close(), guest.close()])
})
