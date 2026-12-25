import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

test('losing the game server is said where the player is looking, and playing goes on once it is back', async ({ page }) => {
  let down = false
  let cut = () => {}
  await useFreshMockRoom(page, 'e2e-outage')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.routeWebSocket(/\/parties\//, (ws) => {
    if (down) return void ws.close({ code: 1011 })
    ws.connectToServer()
    cut = () => void ws.close({ code: 1011 })
  })
  await page.goto('/play')
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 60_000 })
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  down = true
  cut()
  const notice = page.getByText('Lost the table for a moment')
  await expect(notice).toBeInViewport()

  const late = await page.context().newPage()
  await late.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await late.routeWebSocket(/\/parties\//, (ws) => void ws.close({ code: 1011 }))
  await late.goto('/play')
  await expect(late.getByText('The table isn’t answering')).toBeVisible({ timeout: 30_000 })
  await expect(late.getByRole('link', { name: 'Practise on your own' })).toBeVisible()

  down = false
  await expect(notice).toHaveCount(0, { timeout: 30_000 })
})
