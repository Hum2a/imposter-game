import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { useFreshMockRoom } from './mock-room'
import { settled } from './settled'

const status = (off: string[]) => ({ json: { ok: true, release: 'abc1234', protocol: 1, off }, headers: { 'Access-Control-Allow-Origin': '*' } })

test('decoration switched off goes calm, and comes back', async ({ page }) => {
  let off = ['effects']
  await page.route(/:1999\/status$/, (route) => route.fulfill(status(off)))
  await useFreshMockRoom(page, 'e2e-flags')
  await page.goto('/')
  await expect(page.getByRole('button', { name: /start/i }).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced')
  off = []
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full')
})

test('the status page says what is running and what is off', async ({ page }) => {
  await page.route(/:1999\/status$/, (route) => route.fulfill(status(['friends'])))
  await page.goto('/status')
  await expect(page.getByText('The table is open. Come and play.')).toBeVisible()
  await expect(page.getByText('abc1234 · 1')).toBeVisible()
  await expect(page.getByText('Friends', { exact: true })).toBeVisible()
  await settled(page)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.screenshot({ path: 'test-results/status.png' })
  await page.unroute(/:1999\/status$/)
  await page.route(/:1999\/status$/, (route) => route.abort())
  await page.reload()
  await expect(page.getByText('Nobody is answering. Try again in a few minutes.')).toBeVisible()
})
