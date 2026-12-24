import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'

/** Pausing, dropping out, the next-round plan, invite links and recent tables, on the real local party worker. */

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

test('pause, extra time, a dropped player', async ({ browser }) => {
  const room = `e2e-pause-${crypto.randomUUID()}`
  const host = await sit(browser, room, 'Ada')
  const start = host.getByRole('button', { name: /^Start game/i })
  await expect(start).toBeVisible({ timeout: 120_000 })
  const [grace, linus] = await Promise.all([
    sit(browser, room, 'Grace'),
    sit(browser, room, 'Linus'),
  ])
  await expect(host.getByText('Players (3)')).toBeVisible()
  await start.click()
  await host.getByRole('alertdialog').getByRole('button', { name: 'Start anyway' }).click()
  await expect(host.getByRole('textbox', { name: 'Clue word' })).toBeVisible()

  // Extra time once, then the button goes.
  await host.getByRole('button', { name: '+30 seconds' }).click()
  await expect(host.getByRole('button', { name: '+30 seconds' })).toHaveCount(0)
  await expect(grace.getByRole('button', { name: 'Pause' })).toHaveCount(0)

  // Everyone sees the pause and nobody can play until it ends.
  await host.getByRole('button', { name: 'Pause' }).click()
  for (const page of [host, grace, linus]) {
    await expect(page.getByText('The table is paused')).toBeVisible()
  }
  await expect(grace.locator('[inert]').getByRole('textbox', { name: 'Clue word' })).toHaveCount(1)

  // Linus drops: the others are told.
  await linus.context().close()
  await expect(host.getByText('Linus lost connection and is trying to get back.')).toBeVisible()
  await host.getByRole('button', { name: 'Carry on' }).click()
  await expect(grace.getByText('The table is paused')).toHaveCount(0)

  // The other two finish; the round ends when Linus loses the seat.
  for (const page of [host, grace]) {
    await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
    await page.getByRole('button', { name: 'Submit clue' }).click()
  }
  await expect(host.getByText('Linus dropped out of this round.')).toBeVisible({ timeout: 70_000 })
  await Promise.all([host, grace].map((p) => p.context().close()))
})

test('the table sees the next round, and the host can change its words', async ({ browser }) => {
  const room = `e2e-plan-${crypto.randomUUID()}`
  const host = await sit(browser, room, 'Ada')
  const start = host.getByRole('button', { name: /^Start game/i })
  await expect(start).toBeVisible({ timeout: 120_000 })
  const guests = await Promise.all([sit(browser, room, 'Grace'), sit(browser, room, 'Linus')])
  const all = [host, ...guests]
  await expect(host.getByText('Players (3)')).toBeVisible()
  await start.click()
  await host.getByRole('alertdialog').getByRole('button', { name: 'Start anyway' }).click()
  for (const page of all) {
    await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
    await page.getByRole('button', { name: 'Submit clue' }).click()
  }
  await host.getByRole('button', { name: 'Call vote', exact: true }).click()
  for (const [page, name] of [[host, 'Grace'], [guests[0], 'Linus'], [guests[1], 'Grace']] as const) {
    await page.getByRole('radio', { name: `Select ${name} to vote for` }).click()
    await page.getByRole('button', { name: /^Confirm vote/ }).click()
  }
  const guess = guests[0].getByRole('textbox', { name: 'Crew word' })
  const words = host.getByLabel('Words')
  await expect(guess.or(guests[0].getByText('Next round', { exact: true }))).toBeVisible()
  if (await guess.isVisible()) {
    await guess.fill('nope')
    await guests[0].getByRole('button', { name: 'Lock in guess' }).click()
  }
  await words.selectOption('food')
  await expect(guests[1].getByText('Words: Food & drinks')).toBeVisible()
  await host.getByRole('button', { name: 'Start next round with a new word' }).click()
  await expect(guests[1].getByRole('textbox', { name: 'Clue word' })).toBeVisible()
  await Promise.all(all.map((p) => p.context().close()))
})

test('an invite link shows the table first, and bad codes get help', async ({ browser }) => {
  const code = `T${crypto.randomUUID().replaceAll('-', '').slice(0, 9).toUpperCase()}`
  const host = await sit(browser, `lobby-${code}`, 'Ada')
  await expect(host.getByRole('button', { name: /^Start game/i })).toBeVisible({ timeout: 120_000 })

  const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'en-GB' })
  const friend = await context.newPage()
  await friend.goto(`/play/${code.toLowerCase()}`)
  await expect(friend.getByRole('heading', { name: 'Ada’s table' })).toBeVisible()
  await expect(friend.getByText('1 player there, waiting to start.')).toBeVisible()
  await expect(friend.getByRole('link', { name: 'Join the table' })).toHaveAttribute(
    'href',
    `/play?room=${code}`
  )

  await friend.goto('/play/x')
  await expect(friend.getByRole('heading', { name: 'That code doesn’t look right' })).toBeVisible()
  await friend.getByLabel('Room code').fill('!')
  await friend.getByRole('button', { name: 'Go' }).click()
  await expect(friend.getByText('Use 4 to 16 letters and numbers.')).toBeVisible()

  // Recent tables: only on this device, checked before going back, and easy to forget.
  await friend.evaluate((c) => {
    const at = Date.now()
    localStorage.setItem(
      'imposter-recent-rooms',
      JSON.stringify([{ code: c, at }, { code: 'NOBODYHERE', at }])
    )
  }, code)
  await friend.reload()
  await friend.getByRole('button', { name: 'Rejoin NOBODYHERE' }).click()
  await expect(friend.getByText('Nobody’s at NOBODYHERE any more.')).toBeVisible()
  await friend.getByRole('button', { name: `Rejoin ${code}` }).click()
  await friend.waitForURL(`**/play?room=${code}`)
  await friend.goto('/play/x')
  await friend.getByRole('button', { name: 'Clear this list' }).click()
  await expect(friend.getByText('Recent tables')).toHaveCount(0)
  await Promise.all([context.close(), host.context().close()])
})
