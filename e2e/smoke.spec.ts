import { expect, test } from '@playwright/test'

test('app shell loads', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('imposter-mock-room', 'e2e-smoke')
  })
  await page.goto('/')
  await expect(page.locator('body')).toBeVisible()
  // Do not accept “game server not configured”: that usually means the preview bundle was built without VITE_PARTYKIT_HOST (see playwright.config webServer.env).
  // Lobby copy matches this more than once (“Imposter 0”, “Imposter word”); any one of them means the shell loaded.
  await expect(page.getByText(/Imposter|Connecting|Conectando/).first()).toBeVisible({
    timeout: 30_000,
  })
  await expect(page.getByText(/game server not configured/i)).toHaveCount(0)
})
