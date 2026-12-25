import { expect, test } from '@playwright/test'
import { expectFits } from './fits'
import { useFreshMockRoom } from './mock-room'

test('a full table keeps knocking until a chair is free, and a sleeping one can be woken', async ({ page }) => {
  test.slow()
  let answer: 'FULL' | 'QUIET' | null = 'FULL'
  let knocks = 0
  await useFreshMockRoom(page, 'e2e-full')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.routeWebSocket(/\/parties\//, (ws) => {
    knocks += 1
    if (answer) {
      ws.onMessage(() => {
        ws.send(JSON.stringify({ type: 'ERROR', code: answer }))
        void ws.close({ code: 4000 })
      })
    } else ws.connectToServer()
  })
  await page.goto('/play')
  await expect(page.getByText('Every chair is taken')).toBeVisible({ timeout: 60_000 })
  await expectFits(page, 'full table')
  await expect.poll(() => knocks, { timeout: 25_000 }).toBe(2)
  await expect(page.getByText('Every chair is taken')).toBeVisible()
  answer = null
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 60_000 })

  answer = 'QUIET'
  await page.reload()
  await expect(page.getByText('The table went to sleep')).toBeVisible({ timeout: 30_000 })
  answer = null
  await page.getByRole('button', { name: 'Join again' }).click()
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 30_000 })
})
