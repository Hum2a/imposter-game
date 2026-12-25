import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

test('end game returns the host to a working lobby without a refresh', async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-end-game')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/play')
  const start = page.getByRole('button', { name: /Start game/i })
  await start.click({ timeout: 120_000 })
  await expect(page.getByRole('button', { name: /Call vote now/i })).toBeDisabled()
  await page.getByRole('button', { name: /^End game$/i }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: /^End game$/i }).click()
  await expect(start).toBeVisible()
  await start.click()
  await expect(page.locator('#game').getByText(/Write your clue/i)).toBeVisible()
})

test('a second browser using the same player id is refused, a refresh is not', async ({
  browser,
}) => {
  const roomId = `e2e-seat-${crypto.randomUUID()}`
  const open = async () => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.addInitScript((id) => {
      window.localStorage.setItem('i18nextLng', 'en')
      window.sessionStorage.setItem('imposter-mock-room', id)
    }, roomId)
    await page.goto('/play')
    return page
  }
  const owner = await open()
  const start = owner.getByRole('button', { name: /Start game/i })
  await expect(start).toBeVisible({ timeout: 120_000 })
  const intruder = await open()
  await expect(intruder.getByText('That seat is taken')).toBeVisible()
  // A later broadcast must not let the refused browser see the seat.
  await start.click()
  await expect(owner.locator('#game').getByText(/Write your clue/i)).toBeVisible()
  await expect(intruder.getByText('That seat is taken')).toBeVisible()
  await owner.reload()
  await expect(owner.locator('#game').getByText(/Write your clue/i)).toBeVisible()
  await Promise.all([owner.context().close(), intruder.context().close()])
})
