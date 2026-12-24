import { expect, test } from '@playwright/test'

test('one person fills the table with bots and plays a round', async ({ page }) => {
  await page.addInitScript((room) => {
    window.localStorage.setItem('i18nextLng', 'en')
    window.sessionStorage.setItem('imposter-mock-room', room)
  }, `e2e-bots-${crypto.randomUUID()}`)
  await page.goto('/play')
  const add = page.getByRole('button', { name: 'Add a bot' })
  await expect(add).toBeVisible({ timeout: 60_000 })
  for (const count of [2, 3, 4]) {
    await add.click()
    await expect(page.getByText(`Players (${count})`)).toBeVisible()
  }
  await page.getByRole('button', { name: 'Remove Waffle (bot)' }).click()
  await expect(page.getByText('Players (3)')).toBeVisible()
  await expect(page.getByText('Waffle (bot)')).toHaveCount(0)

  await page.getByRole('button', { name: /^Start game/i }).click()
  await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
  await page.getByRole('button', { name: 'Submit clue' }).click()
  await expect(page.getByText('Everyone’s clues')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Call vote', exact: true }).click()
  await page.getByRole('radio', { name: 'Select Biscuit (bot) to vote for' }).click()
  await page.getByRole('button', { name: /^Confirm vote/ }).click()
  // The bots vote by themselves: the round ends, or a caught player gets a last guess.
  await expect(page.getByText('2/3 voted').or(page.getByText('3/3 voted'))).toHaveCount(0, {
    timeout: 30_000,
  })
})
