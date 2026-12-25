import { expect, test } from '@playwright/test'

test('nothing the pages do breaks the security policy, and it is really switched on', async ({ page }) => {
  const blocked: string[] = []
  page.on('console', (message) => {
    if (/Content Security Policy|Permissions-Policy/i.test(message.text())) blocked.push(message.text())
  })
  for (const path of ['/?landing', '/play', '/about', '/daily', '/tutorial', '/tables', '/how-to-play', '/privacy']) {
    const answer = await page.goto(path)
    expect(answer?.headers()['content-security-policy']).toContain("default-src 'self'")
    await expect(page.locator('main').first()).toBeVisible({ timeout: 60_000 })
    await page.waitForLoadState('networkidle')
  }
  await page.goto('/about')
  const toy = page.frameLocator('iframe')
  await expect(toy.locator('button').first()).toBeVisible()
  expect(blocked).toEqual([])

  await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.sneaked = true'
    document.head.append(script)
  })
  expect(await page.evaluate(() => 'sneaked' in window)).toBe(false)
  expect(blocked.length).toBeGreaterThan(0)
})
