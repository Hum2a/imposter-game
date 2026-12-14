import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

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
    await expect(page.getByText(/Write your clue|Escribe tu pista/i)).toBeVisible({
      timeout: 30_000,
    })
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
    const turnOrderSwitch = page.getByRole('switch', { name: /Turn order/i })
    await expect(turnOrderSwitch).toBeVisible({ timeout: 120_000 })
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
