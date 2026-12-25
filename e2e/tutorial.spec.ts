import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'
import { settled } from './settled'

const noSeriousProblems = async (page: Page) => {
  await settled(page)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
}

test('the practice round can be finished, repeated and skipped', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/tutorial')
  await expect(page.getByRole('heading', { name: 'This is your secret word' })).toBeFocused()
  await page.getByRole('button', { name: 'Got it' }).click()
  await page.getByLabel('Your clue').fill('beach')
  await page.keyboard.press('Enter')
  await expect(page.getByText(/^Too easy!/)).toBeVisible()
  await page.getByLabel('Your clue').fill('Towel')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /^Waffle/ }).click()
  await expect(page.getByText(/Look at Biscuit/)).toBeVisible()
  await noSeriousProblems(page)
  await page.getByRole('button', { name: 'On to the vote' }).click()
  await page.getByRole('button', { name: /^Biscuit/ }).click()
  await page.getByRole('button', { name: 'Lock in my vote' }).click()
  await expect(page.getByText('Biscuit was the imposter. The crew wins!')).toBeVisible()
  await expect(page.getByText('Biscuit: 3 votes')).toBeVisible()
  await noSeriousProblems(page)
  await page.getByRole('button', { name: 'Practise again' }).click()
  await expect(page.getByText('Step 1 of 5')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page).toHaveURL(/\/play/)
})

test('practising from the lobby keeps the seat', async ({ page }) => {
  await useFreshMockRoom(page, 'e2e-practice')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/play')
  await page.getByRole('button', { name: 'Add a bot' }).click({ timeout: 60_000 })
  await expect(page.getByText('Players (2)')).toBeVisible()
  await page.getByRole('button', { name: 'Try a practice round' }).click()
  await expect(page.getByText('Step 1 of 5')).toBeVisible()
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('Players (2)')).toBeVisible()
})
