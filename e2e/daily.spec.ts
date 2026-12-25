import { expect, test } from '@playwright/test'

test('daily puzzle: three picks, a spoiler-free result, a streak, and no second go', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.clock.install({ time: new Date('2026-12-24T10:00:00Z') })
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/daily')
  await expect(page.getByRole('heading', { name: 'Daily Imposter' })).toBeVisible()
  await expect(page.getByText('#358')).toBeVisible()
  const seats = page.locator('main ul').getByRole('button')
  for (const table of [1, 2, 3]) {
    await expect(page.getByText(`Table ${table} of 3`)).toBeVisible()
    await expect(seats).toHaveCount(5)
    await seats.first().click()
    await expect(page.getByRole('status').filter({ hasText: 'Everyone else had' })).toBeVisible()
    if (table === 1) {
      // Refreshing does not give the pick back.
      await page.reload()
      await expect(page.getByText('Table 2 of 3')).toBeVisible()
      continue
    }
    await page.getByRole('button', { name: table === 3 ? 'See your result' : 'Next table' }).click()
  }
  await expect(page.getByText(/^You caught \d of 3$/)).toBeVisible()
  await expect(page.getByText('1 day streak')).toBeVisible()
  await expect(page.getByText('Next puzzle in 14h 0m')).toBeVisible()
  await page.getByRole('button', { name: 'Copy result' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/^Daily Imposter #358 \d\/3\r?\n(✅|❌){3}\r?\nhttp:\/\/[^\s]+\/daily$/u)

  await page.clock.setFixedTime(new Date('2026-12-25T00:01:00Z'))
  await page.reload()
  await expect(page.getByText('Table 1 of 3')).toBeVisible()
  await expect(page.getByText('1 day streak')).toBeVisible()
})
