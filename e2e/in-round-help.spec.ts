import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'
import { openMoreRules } from './mock-room'

/** Rules, tips, clue drafts, changing a vote and spectators' guesses, on the real local party worker. */

const expect = baseExpect.configure({ timeout: 20_000 })
test.describe.configure({ mode: 'default', timeout: 240_000 })

async function sit(browser: Browser, room: string, player: string): Promise<Page> {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.addInitScript(
    (s) => {
      window.localStorage.setItem('i18nextLng', 'en')
      window.sessionStorage.setItem('imposter-mock-room', s.room)
      window.sessionStorage.setItem('imposter-mock-player', s.player)
    },
    { room, player }
  )
  await page.goto('/play')
  return page
}

test('help during a round, a saved draft, a changed vote and a spectator’s guess', async ({
  browser,
}) => {
  const room = `e2e-help-${crypto.randomUUID()}`
  const host = await sit(browser, room, 'Ada')
  const start = host.getByRole('button', { name: /^Start game/i })
  await expect(start).toBeVisible({ timeout: 120_000 })
  const [grace, linus] = await Promise.all([
    sit(browser, room, 'Grace'),
    sit(browser, room, 'Linus'),
  ])
  await expect(host.getByText('Players (3)')).toBeVisible()
  await openMoreRules(host)
  const writeSeconds = host.getByLabel(/Seconds to write a clue/i)
  await writeSeconds.fill('120')
  await writeSeconds.blur()
  await start.click()
  await host.getByRole('alertdialog').getByRole('button', { name: 'Start anyway' }).click()

  // The tip shows once. The drawer has this table's own numbers.
  const clue = host.getByRole('textbox', { name: 'Clue word' })
  await expect(clue).toBeVisible()
  await expect(host.getByRole('complementary', { name: 'Tip' })).toContainText('Give a clue')
  await host.getByRole('button', { name: 'Rules', exact: true }).click()
  await expect(host.getByRole('dialog', { name: 'House rules' })).toContainText(
    'You have 120 seconds.'
  )
  await host.keyboard.press('Escape')
  await expect(host.getByRole('dialog')).toHaveCount(0)

  // Spaces are explained, and a draft survives a refresh.
  await clue.fill('half done')
  await expect(host.getByText('One word only, so we left the space out.')).toBeVisible()
  await expect(clue).toHaveValue('halfdone')
  await host.reload()
  await expect(clue).toHaveValue('halfdone')
  await expect(host.getByRole('complementary', { name: 'Tip' })).toHaveCount(0)

  // A sent clue can still be changed.
  await host.getByRole('button', { name: 'Submit clue' }).click()
  await host.getByRole('button', { name: 'Change it' }).click()
  await clue.fill('better')
  await host.getByRole('button', { name: 'Submit clue' }).click()
  await expect(host.getByText(/better/).first()).toBeVisible()

  const watcher = await sit(browser, room, 'Margaret')
  await watcher.getByRole('button', { name: 'Grace', exact: true }).click()
  await expect(watcher.getByText('You suspect Grace.')).toBeVisible()

  for (const page of [grace, linus]) {
    await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
    await page.getByRole('button', { name: 'Submit clue' }).click()
  }
  await host.getByRole('button', { name: 'Call vote', exact: true }).click()

  const pick = async (page: Page, name: string, button: RegExp) => {
    await page.getByRole('radio', { name: `Select ${name} to vote for` }).click()
    await page.getByRole('button', { name: button }).click()
  }
  await expect(host.getByText('You haven’t voted yet.')).toBeVisible()
  await pick(host, 'Linus', /^Confirm vote/)
  await expect(host.getByText(/^You voted for Linus\./)).toBeVisible()
  await pick(host, 'Grace', /^Confirm vote/)
  await expect(host.getByText(/^You voted for Grace\./)).toBeVisible()
  await host.getByRole('button', { name: 'Take my vote back' }).click()
  await expect(host.getByText('You haven’t voted yet.')).toBeVisible()
  await pick(host, 'Grace', /^Confirm vote/)
  await pick(linus, 'Grace', /^Confirm vote/)
  await expect(watcher.getByText('You suspect Grace.')).toBeVisible()
  await pick(grace, 'Ada', /^Confirm vote/)

  // Grace is out either way; an imposter Grace gets a last guess first.
  const guess = grace.getByRole('textbox', { name: 'Crew word' })
  const table = watcher.getByText('Best spectators')
  await expect(guess.or(grace.getByText('Best spectators'))).toBeVisible()
  if (await guess.isVisible()) {
    await guess.fill('nope')
    await grace.getByRole('button', { name: 'Lock in guess' }).click()
  }
  await expect(table).toBeVisible()
  await expect(watcher.getByText(/^(1|0) of 1 right$/)).toBeVisible()
  await expect(
    watcher.getByText(/You spotted it: Grace was an imposter|Not this time\. Grace wasn’t/)
  ).toBeVisible()
  await Promise.all([host, grace, linus, watcher].map((p) => p.context().close()))
})
