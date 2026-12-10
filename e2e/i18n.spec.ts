import { expect, test } from '@playwright/test'

test('Spanish strings load from saved language', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('imposter-mock-room', 'e2e-i18n')
    window.localStorage.setItem('i18nextLng', 'es')
  })
  await page.goto('/')
  // Stable lobby copy, not the one-frame “Conectando…” splash (mock auth is ready on first paint).
  await expect(page.getByRole('button', { name: 'Empezar partida' })).toBeVisible({
    timeout: 120_000,
  })
})
