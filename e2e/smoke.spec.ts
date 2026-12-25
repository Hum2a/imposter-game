import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

test('app shell loads', async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-smoke')
  await page.goto('/')
  await expect(page.locator('body')).toBeVisible()
  // Do not accept “set the table wrong”: that usually means the preview bundle was built without VITE_PARTYKIT_HOST (see playwright.config webServer.env).
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(/set the table wrong/i)).toHaveCount(0)
})
