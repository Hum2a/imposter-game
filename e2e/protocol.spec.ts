import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

/** Plays a server of another version by changing its messages on the way in. */
const serverSays = (page: import('@playwright/test').Page, change: (m: Record<string, unknown>) => object) =>
  page.routeWebSocket(/\/parties\//, (ws) => {
    const server = ws.connectToServer()
    server.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as Record<string, unknown>
      ws.send(JSON.stringify(typeof message.phase === 'string' ? change(message) : message))
    })
  })

test.beforeEach(async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-protocol')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
})

test('a newer server offers the new version once, between rounds', async ({ page }) => {
  await serverSays(page, (m) => ({ ...m, protocol: 99 }))
  await page.goto('/play')
  const toast = page.getByText('Fresh cards are here')
  await expect(toast).toBeVisible({ timeout: 60_000 })
  const reloaded = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Switch now' }).click()
  await reloaded
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 30_000 })
  await expect(toast).toHaveCount(0)
})

test('a page that is too old says so and offers to load again', async ({ page }) => {
  await serverSays(page, () => ({ type: 'ERROR', code: 'OLD_CLIENT' }))
  await page.goto('/play')
  await expect(page.getByText('This page is from an old deck')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Switch now' })).toBeVisible()
})
