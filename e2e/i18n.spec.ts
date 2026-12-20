import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

test('Spanish strings load from saved language', async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-i18n')
  await page.addInitScript(() => {
    window.localStorage.setItem('i18nextLng', 'es')
  })
  await page.goto('/play')
  // Stable lobby copy, not the one-frame “Conectando…” splash (mock auth is ready on first paint).
  await expect(page.getByRole('button', { name: 'Empezar partida' })).toBeVisible({
    timeout: 120_000,
  })
})
