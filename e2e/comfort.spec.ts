import { expect, test, type Page } from '@playwright/test'
import { expectFits } from './fits'
import { useFreshMockRoom } from './mock-room'

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/comfort-${name}.png`, fullPage: true })
}

test('the biggest, widest letters fit a phone through a whole round', async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await useFreshMockRoom(page, 'e2e-comfort')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/play')
  await expect(page.getByRole('button', { name: /Start game/i })).toBeVisible({ timeout: 120_000 })
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-motion', 'minimal')

  await page.getByRole('button', { name: 'Comfort' }).click()
  const panel = page.getByRole('dialog', { name: 'Reading and motion' })
  await panel.getByText('150%').click()
  await panel.getByText('Dyslexia').click()
  await panel.getByLabel('More space between letters').click()
  await expect(html).toHaveCSS('font-size', '24px')
  await shot(page, 'panel')
  await expectFits(page, 'settings')

  await page.reload()
  await expect(page.getByRole('button', { name: /Start game/i })).toBeVisible({ timeout: 60_000 })
  await expect(html).toHaveCSS('font-size', '24px')
  await expect(html).toHaveAttribute('data-font', 'dyslexic')
  await page.getByRole('button', { name: /Add a bot/i }).click()
  await expect(page.getByText('(bot)').first()).toBeVisible()
  await shot(page, 'lobby')
  await expectFits(page, 'lobby')

  await page.getByRole('button', { name: /Start game/i }).click()
  await expect(page.getByLabel(/Clue word/i)).toBeVisible({ timeout: 30_000 })
  await shot(page, 'clue')
  await expectFits(page, 'clue')
  await page.getByLabel(/Clue word/i).fill('orchard')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /Call vote/i })).toBeVisible({ timeout: 30_000 })
  await shot(page, 'table')
  await expectFits(page, 'clue reveal')
  await page.getByRole('button', { name: /Call vote/i }).click()
  await expect(page.getByRole('radio', { name: /to vote for/i })).toBeVisible({ timeout: 30_000 })
  await shot(page, 'vote')
  await expectFits(page, 'voting')
  await page.getByRole('radio', { name: /to vote for/i }).click()
  await page.getByRole('button', { name: /^Confirm/i }).click()
  await expect(page.getByText(/How the round unfolded/i)).toBeVisible({ timeout: 60_000 })
  await shot(page, 'reveal')
  await expectFits(page, 'reveal')

  for (const path of ['/about', '/daily', '/how-to-play', '/tables', '/tutorial']) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 })
    await expectFits(page, path)
  }
  await shot(page, 'site')
})

test('movement can be turned down on a device that never asked', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-motion', 'full')
  await page.getByRole('button', { name: 'Comfort' }).click()
  await page.getByText('Calm', { exact: true }).click()
  await expect(html).toHaveAttribute('data-motion', 'reduced')
  await expect(page.getByText('Cards still turn. No confetti, sparks or glows.')).toBeVisible()
  await page.reload()
  await expect(html).toHaveAttribute('data-motion', 'reduced')
})

test('a weak phone starts calm, says so, and the player can overrule it', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('i18nextLng', 'en')
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => 2 })
  })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-motion', 'reduced')
  await page.getByRole('button', { name: 'Comfort' }).click()
  await expect(page.getByText(/calmed things down/)).toBeVisible()
  await page.getByText('Full', { exact: true }).click()
  await expect(html).toHaveAttribute('data-motion', 'full')
  await page.reload()
  await expect(html).toHaveAttribute('data-motion', 'full')
})
