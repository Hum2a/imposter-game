import { expect, test } from '@playwright/test'

test('a page left open across a deploy reloads itself once when a file is gone', async ({ page }) => {
  await page.goto('/?landing')
  await expect(page.locator('#site-main')).toBeVisible()
  let loads = 0
  page.on('load', () => loads++)
  const gone = () => page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true })))
  const reloaded = page.waitForEvent('load')
  await gone()
  await reloaded
  await expect(page.locator('#site-main')).toBeVisible()
  await gone()
  await page.waitForTimeout(1_000)
  expect(loads).toBe(1)
})
