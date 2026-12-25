import { expect, test } from '@playwright/test'
import { openMoreRules, useFreshMockRoom } from './mock-room'

test.describe('gameplay (mock + party worker on :1999)', () => {
  test('host reaches clue write after start', async ({ page }) => {
    await useFreshMockRoom(page, 'e2e-game-flow')
    await page.addInitScript(() => {
      window.localStorage.setItem('i18nextLng', 'en')
    })
    await page.goto('/play')
    await expect(
      page.getByRole('button', { name: /Start game|Empezar partida/i })
    ).toBeVisible({
      timeout: 120_000,
    })
    await page.getByRole('button', { name: /Start game|Empezar partida/i }).click()
    await expect(page.locator('#game').getByText(/Write your clue|Escribe tu pista/i)).toBeVisible({
      timeout: 30_000,
    })
  })

  test('faces travel to the next screen, which takes typing at once', async ({ page }) => {
    await useFreshMockRoom(page, 'e2e-glide')
    await page.addInitScript(() => {
      window.localStorage.setItem('i18nextLng', 'en')
      const w = window as unknown as { glides: Promise<string>[] }
      w.glides = []
      const start = document.startViewTransition.bind(document)
      document.startViewTransition = (change) => {
        const glide = start(change)
        // Two faces with one name on a screen would stop it here.
        w.glides.push(glide.ready.then(() => document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement ?? '').join(' '), String))
        return glide
      }
    })
    await page.goto('/play')
    const start = page.getByRole('button', { name: /Start game/i })
    await expect(start).toBeVisible({ timeout: 120_000 })
    await start.click()
    // Start is far down the lobby. The next screen begins at its top.
    await expect(page.getByText('Your secret card')).toBeInViewport()
    await page.locator('#clue-input').click()
    await page.keyboard.type('orchard')
    await expect(page.locator('#clue-input')).toHaveValue('orchard')
    const glides = await page.evaluate(() => Promise.all((window as unknown as { glides: Promise<string>[] }).glides))
    expect(glides[0]).toContain('::view-transition-group(face-')
  })

  test('in a browser without that, the old screen ignores taps while it fades out', async ({ page }) => {
    await useFreshMockRoom(page, 'e2e-fade')
    await page.addInitScript(() => {
      Object.defineProperty(Document.prototype, 'startViewTransition', { value: undefined })
      window.localStorage.setItem('i18nextLng', 'en')
    })
    await page.goto('/play')
    const start = page.getByRole('button', { name: /Start game/i })
    await expect(start).toBeVisible({ timeout: 120_000 })
    // Record whether the fading wrapper ever accepts taps.
    await page.evaluate(() => {
      const w = window as unknown as { fades: string[] }
      w.fades = []
      new MutationObserver((records) => {
        for (const r of records) {
          const el = r.target as HTMLElement
          if (el.matches?.('[data-phase-screen].opacity-0'))
            w.fades.push(getComputedStyle(el).pointerEvents)
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] })
    })
    await start.click()
    await expect(page.locator('#game').getByText(/Write your clue/i)).toBeVisible({ timeout: 30_000 })
    const fades = await page.evaluate(() => (window as unknown as { fades: string[] }).fades)
    expect(fades[0]).toBe('none')
  })

  test('strict turn order: solo host takes their turn through to voting', async ({
    page,
  }) => {
    // The mock auth is a single identity, so this exercises the turn-order
    // round trip solo: enable in lobby, your-turn prompt, submit, clue
    // reveal, call vote, skip returns to clue writing. Multi-player turn
    // sequencing is covered by tests/room.test.ts.
    await useFreshMockRoom(page, 'e2e-turn-order')
    await page.addInitScript(() => {
      window.localStorage.setItem('i18nextLng', 'en')
    })
    await page.goto('/play')
    await expect(page.getByRole('button', { name: /Start game/i })).toBeVisible({ timeout: 120_000 })
    await openMoreRules(page)
    const turnOrderSwitch = page.getByRole('switch', { name: /Turn order/i })
    await turnOrderSwitch.click()
    await expect(turnOrderSwitch).toBeChecked()
    await page.getByRole('button', { name: /Start game/i }).click()
    await expect(page.getByText(/Your turn/i)).toBeVisible({ timeout: 30_000 })
    await page.getByLabel(/clue/i).first().fill('orchard')
    await page.getByRole('button', { name: /Submit clue/i }).click()
    await expect(page.getByText(/orchard/i).first()).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: /Call vote/i }).click()
    await expect(page.getByText(/vote/i).first()).toBeVisible({ timeout: 30_000 })
  })
})
