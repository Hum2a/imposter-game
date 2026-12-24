import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { openMoreRules } from './mock-room'

test('a three-round series ends with a champion and a card to save', async ({ page }) => {
  test.setTimeout(240_000)
  await page.addInitScript((room) => {
    window.localStorage.setItem('i18nextLng', 'en')
    window.sessionStorage.setItem('imposter-mock-room', room)
  }, `e2e-series-${crypto.randomUUID()}`)
  await page.goto('/play')
  const add = page.getByRole('button', { name: 'Add a bot' })
  await expect(add).toBeVisible({ timeout: 60_000 })
  for (const count of [2, 3, 4]) {
    await add.click()
    await expect(page.getByText(`Players (${count})`)).toBeVisible()
  }
  await openMoreRules(page)
  await page.getByLabel('Match length').selectOption('Series of 3 rounds')
  await page.getByRole('switch', { name: 'Final guess' }).click()
  await page.getByRole('button', { name: /^Start game/i }).click()

  const champion = page.getByText(/is the series champion!$|share the title!$/)
  const next = page.getByRole('button', { name: 'Start next round with a new word' })
  const clue = page.getByRole('textbox', { name: 'Clue word' })
  const callVote = page.getByRole('button', { name: 'Call vote', exact: true })
  const ballot = page.getByRole('radio', { name: /\(bot\) to vote for$/ }).first()
  const seen = new Set<string>()
  // Bots vote as they like, so a round may skip its vote and go back to clues.
  await expect(async () => {
    if (await champion.isVisible()) return
    const quick = { timeout: 1500 }
    if (await next.isVisible()) {
      seen.add((await page.getByText(/^Round \d of 3 played\./).innerText(quick)).slice(0, 7))
      await next.click(quick)
    } else if (await ballot.isVisible()) {
      await ballot.click(quick)
      await page.getByRole('button', { name: /^Confirm vote/ }).click(quick)
    } else if (await clue.isVisible()) {
      await clue.fill('thing', quick)
      await page.getByRole('button', { name: 'Submit clue' }).click(quick)
    } else if (await callVote.isVisible()) await callVote.click(quick)
    throw new Error('series still going')
  }).toPass({ timeout: 200_000, intervals: [300] })

  expect([...seen]).toEqual(['Round 1', 'Round 2'])
  await expect(page.getByText('Series over after 3 rounds.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Podium' })).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save winner’s card' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('imposter-champion.png')
  const png = readFileSync(await file.path())
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  await expect(page.getByText('Card saved.')).toBeVisible()
})
