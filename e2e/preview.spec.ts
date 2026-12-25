import { expect, test } from '@playwright/test'

/** Runs only against a site that is already up. See docs/PREVIEWS.md. */
test.skip(!process.env.PREVIEW_URL, 'needs PREVIEW_URL')
// A new worker's address can take a while to answer everywhere.
test.describe.configure({ retries: 3 })

test('a table opens and a round starts', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/play')
  const bot = page.getByRole('button', { name: 'Add a bot' })
  await bot.click({ timeout: 60_000 })
  await expect(page.getByText('Players (2)')).toBeVisible()
  await bot.click()
  await expect(page.getByText('Players (3)')).toBeVisible()
  await page.getByRole('button', { name: /^Start game/i }).click()
  await expect(page.getByRole('button', { name: 'Hold to peek' })).toBeVisible({ timeout: 20_000 })
})
