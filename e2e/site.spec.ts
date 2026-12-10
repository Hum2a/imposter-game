import { expect, test } from '@playwright/test'

test('how to play and unknown routes render', async ({ page }) => {
  await page.goto('/how-to-play')
  await expect(page.getByRole('heading', { name: /how to play/i })).toBeVisible()
  await page.goto('/does-not-exist')
  await expect(page.getByRole('heading', { name: /wandered off/i })).toBeVisible()
})
