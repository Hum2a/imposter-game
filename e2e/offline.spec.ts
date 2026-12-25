import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })

test('without internet the game still opens, says so, and offers practice', async ({ page, context }) => {
  await page.goto('/how-to-play')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)

  await page.goto('/play')
  await expect(page.getByText('You’re offline')).toBeVisible()
  await page.getByRole('link', { name: 'Practise on your own meanwhile' }).click()
  await expect(page).toHaveURL(/\/tutorial$/)
  await expect(page.getByRole('heading').first()).toBeVisible()
})

test('losing the internet at the table is said out loud, and the seat comes back', async ({ page, context }) => {
  await page.addInitScript((room) => window.sessionStorage.setItem('imposter-mock-room', room), `e2e-offline-${crypto.randomUUID()}`)
  await page.goto('/play')
  await expect(page.locator('#game')).toBeVisible({ timeout: 60_000 })
  await context.setOffline(true)
  await expect(page.getByText(/^You’re offline\. We’ll bring you back/)).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByText(/^You’re offline/)).toBeHidden({ timeout: 30_000 })
})
