import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'
import { openMoreRules } from './mock-room'

/** A whole game between separate browsers and the real local party worker. */

const NAMES = ['Ada', 'Grace', 'Linus', 'Margaret'] as const
// Several full browsers share one machine here, so allow for slow frames.
const expect = baseExpect.configure({ timeout: 20_000 })

// Each test opens three or four browsers, so they take turns instead of running side by side.
test.describe.configure({ mode: 'default', timeout: 240_000 })

type Seat = { name: string; page: Page }

async function sit(browser: Browser, roomId: string, name: string): Promise<Seat> {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.addInitScript(
    ({ room, player }) => {
      window.localStorage.setItem('i18nextLng', 'en')
      window.sessionStorage.setItem('imposter-mock-room', room)
      window.sessionStorage.setItem('imposter-mock-player', player)
    },
    { room: roomId, player: name }
  )
  await page.goto('/play')
  return { name, page }
}

const start = (page: Page) => page.getByRole('button', { name: /^Start game/i })
/** Guests say they are ready, so Start does not stop to ask. */
const readyUp = async (seats: Seat[]) => {
  await Promise.all(
    seats.slice(1).map((s) => s.page.getByRole('button', { name: 'I’m ready' }).click())
  )
  await expect(seats[0]!.page.getByText('Everyone’s ready!')).toBeVisible()
}
const everyone = (seats: Seat[], check: (page: Page) => Promise<void>) =>
  Promise.all(seats.map((s) => check(s.page)))

/** What this browser shows: its role and its one word. */
async function secretOf(page: Page) {
  const title = page.getByText(/^Your word( \(imposter\))?$/)
  const card = page.getByRole('button', { name: 'Hold to peek' })
  await expect(card).toBeVisible()
  await expect(title).toHaveCount(0)
  await card.press('Enter')
  await expect(title).toBeVisible()
  const secret = {
    imposter: (await title.textContent())!.includes('imposter'),
    word: (await page.locator('p.text-4xl').textContent())!.trim(),
  }
  await card.press('Enter')
  await expect(title).toHaveCount(0)
  return secret
}

async function writeClue(page: Page) {
  await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
  await page.getByRole('button', { name: 'Submit clue' }).click()
}

test('four browsers play lobby to reveal, rematch and end the game', async ({ browser }) => {
  const roomId = `e2e-table-${crypto.randomUUID()}`
  const seats: Seat[] = [await sit(browser, roomId, NAMES[0])]
  const host = seats[0]!.page
  await expect(start(host)).toBeVisible({ timeout: 120_000 })
  seats.push(...(await Promise.all(NAMES.slice(1).map((n) => sit(browser, roomId, n)))))
  await everyone(seats, async (page) => {
    await expect(page.getByText('Players (4)')).toBeVisible()
  })
  // Four browsers can be slow; the default 20s clue timer must not end the phase mid-typing.
  await openMoreRules(host)
  const writeSeconds = host.getByLabel(/Seconds to write a clue/i)
  await writeSeconds.fill('120')
  await writeSeconds.blur()
  await readyUp(seats)
  await start(host).click()

  // Exactly one imposter; the crew share a word the imposter does not have.
  const secrets = await Promise.all(seats.map((s) => secretOf(s.page)))
  const imposterAt = secrets.findIndex((s) => s.imposter)
  expect(secrets.filter((s) => s.imposter)).toHaveLength(1)
  const secretTitle = host.getByText(/^Your word( \(imposter\))?$/)
  await host.getByRole('button', { name: 'Hold to peek' }).hover()
  await host.mouse.down()
  await expect(secretTitle).toBeVisible()
  await host.mouse.move(2, 2)
  await host.mouse.up()
  await expect(secretTitle).toHaveCount(0)
  const crewWords = new Set(secrets.filter((s) => !s.imposter).map((s) => s.word))
  expect(crewWords.size).toBe(1)
  const crewWord = [...crewWords][0]!
  const imposterWord = secrets[imposterAt]!.word
  expect(imposterWord).not.toBe(crewWord)
  for (const [i, seat] of seats.entries()) {
    const other = i === imposterAt ? crewWord : imposterWord
    await expect(seat.page.getByText(other, { exact: true })).toHaveCount(0)
  }

  // A refresh mid-round returns to the same seat, role and word.
  await seats[1]!.page.reload()
  expect(await secretOf(seats[1]!.page)).toEqual(secrets[1])

  await everyone(seats, writeClue)
  await everyone(seats, async (page) => {
    await expect(page.getByText('Everyone’s clues')).toBeVisible()
  })
  await host.getByRole('button', { name: 'Call vote', exact: true }).click()

  const imposterName = seats[imposterAt]!.name
  const scapegoat = seats.find((_, i) => i !== imposterAt)!.name
  await everyone(seats, async (page) => {
    await expect(page.getByText('0/4 voted')).toBeVisible()
  })
  for (const [i, seat] of seats.entries()) {
    const target = i === imposterAt ? scapegoat : imposterName
    await seat.page.getByRole('radio', { name: `Select ${target} to vote for` }).click()
    await seat.page.getByRole('button', { name: /^Confirm vote/ }).click()
  }
  // The caught imposter gets one guess; the others wait and nobody leaks the word to them.
  const caught = seats[imposterAt]!.page
  const guess = caught.getByRole('textbox', { name: 'Crew word' })
  await expect(guess).toBeVisible()
  await expect(caught.getByText(crewWord, { exact: true })).toHaveCount(0)
  for (const seat of seats.filter((_, i) => i !== imposterAt)) {
    await expect(seat.page.getByText(`${imposterName} was an imposter!`)).toBeVisible()
  }
  await guess.fill('nope')
  await caught.getByRole('button', { name: 'Lock in guess' }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByText('The verdict: crew wins')).toBeVisible()
    await expect(page.getByText(`${imposterName} guessed “nope”`).first()).toBeVisible()
    await expect(page.getByText(crewWord, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(imposterWord, { exact: true }).first()).toBeVisible()
  })

  // Rematch, then End game puts the whole table back in the lobby without a refresh.
  await host.getByRole('button', { name: 'Start next round with a new word' }).click()
  await everyone(seats, async (page) => {
    await secretOf(page)
  })
  await host.getByRole('button', { name: 'End game' }).click()
  await host.getByRole('alertdialog').getByRole('button', { name: 'End game' }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByText('Players (4)')).toBeVisible()
  })
  await expect(start(host)).toBeVisible()
  await Promise.all(seats.map((s) => s.page.context().close()))
})

test('points, a stake and a match winner on the podium', async ({ browser }) => {
  const roomId = `e2e-match-${crypto.randomUUID()}`
  const seats: Seat[] = [await sit(browser, roomId, NAMES[0])]
  const host = seats[0]!.page
  await expect(start(host)).toBeVisible({ timeout: 120_000 })
  seats.push(...(await Promise.all(NAMES.slice(1, 3).map((n) => sit(browser, roomId, n)))))
  await expect(host.getByText('Players (3)')).toBeVisible()
  await openMoreRules(host)
  const writeSeconds = host.getByLabel(/Seconds to write a clue/i)
  await writeSeconds.fill('120')
  await writeSeconds.blur()
  await host.getByLabel('Match length').selectOption('5')
  await host.getByRole('switch', { name: 'Stakes' }).click()
  await host.getByRole('switch', { name: 'Final guess' }).click()
  await expect(seats[1]!.page.getByText('First to 5 points wins the match.')).toBeVisible()
  await readyUp(seats)
  await start(host).click()

  /** The crew catch the imposter; anyone who can stake two points does. */
  const playRound = async () => {
    const secrets = await Promise.all(seats.map((s) => secretOf(s.page)))
    const imposterAt = secrets.findIndex((s) => s.imposter)
    await everyone(seats, writeClue)
    await host.getByRole('button', { name: 'Call vote', exact: true }).click()
    let staked = 0
    for (const [i, seat] of seats.entries()) {
      const target = i === imposterAt ? seats[(i + 1) % 3]! : seats[imposterAt]!
      await expect(seat.page.getByText(/^Feeling sure\?/)).toBeVisible()
      const two = seat.page.getByRole('button', { name: '2', exact: true })
      if (i !== imposterAt && (await two.isVisible())) {
        await two.click()
        staked++
      }
      await seat.page.getByRole('radio', { name: `Select ${target.name} to vote for` }).click()
      await seat.page.getByRole('button', { name: /^Confirm vote/ }).click()
    }
    await everyone(seats, async (page) => {
      await expect(page.getByText('The verdict: crew wins')).toBeVisible()
    })
    return staked
  }

  expect(await playRound()).toBe(0)
  await expect(host.getByText('3 points', { exact: true })).toHaveCount(2)
  await host.getByRole('button', { name: 'Start next round with a new word' }).click()
  expect(await playRound()).toBeGreaterThan(0)
  await everyone(seats, async (page) => {
    await expect(page.getByText(/(wins|share) the match!$/)).toBeVisible()
    await expect(page.getByRole('list', { name: 'Podium' })).toBeVisible()
    await expect(page.getByText('Stake +2').first()).toBeVisible()
  })
  await expect(host.getByRole('button', { name: 'New match' })).toBeVisible()
  await host.getByRole('button', { name: 'Back to lobby for everyone' }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByText('Last match')).toBeVisible()
  })
  await Promise.all(seats.map((s) => s.page.context().close()))
})

test('a discussion, last words that turn the vote, then the wheel', async ({ browser }) => {
  const roomId = `e2e-talk-${crypto.randomUUID()}`
  const seats: Seat[] = [await sit(browser, roomId, NAMES[0])]
  const host = seats[0]!.page
  await expect(start(host)).toBeVisible({ timeout: 120_000 })
  seats.push(...(await Promise.all(NAMES.slice(1, 3).map((n) => sit(browser, roomId, n)))))
  await expect(host.getByText('Players (3)')).toBeVisible()
  await openMoreRules(host)
  const writeSeconds = host.getByLabel(/Seconds to write a clue/i)
  await writeSeconds.fill('120')
  await writeSeconds.blur()
  await host.getByLabel('Talk before voting').selectOption('120 seconds')
  await host.getByRole('switch', { name: 'Accused’s last words' }).click()
  await host.getByRole('switch', { name: 'Wheel of rules' }).click()
  await host.getByRole('switch', { name: 'Final guess' }).click()
  await expect(seats[1]!.page.getByText('120 seconds to talk before each vote.')).toBeVisible()
  await readyUp(seats)
  await start(host).click()
  const secrets = await Promise.all(seats.map((s) => secretOf(s.page)))
  const imposter = seats[secrets.findIndex((s) => s.imposter)]!
  const [accused, voter] = seats.filter((s) => s !== imposter) as [Seat, Seat]
  await everyone(seats, writeClue)
  await host.getByRole('button', { name: 'Call vote', exact: true }).click()

  await everyone(seats, async (page) => {
    await expect(page.getByRole('list', { name: 'Speaking order' }).getByRole('listitem')).toHaveCount(3)
  })
  await voter.page.getByLabel('Who about?').selectOption(imposter.name)
  await voter.page.getByRole('button', { name: `I suspect ${imposter.name}` }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByText(`${voter.name}: I suspect ${imposter.name}`)).toBeVisible()
  })
  await accused.page.getByRole('button', { name: 'Vote now' }).click()

  for (const [seat, target] of [
    [imposter, accused],
    [voter, accused],
    [accused, imposter],
  ] as const) {
    await seat.page.getByRole('radio', { name: `Select ${target.name} to vote for` }).click()
    await seat.page.getByRole('button', { name: /^Confirm vote/ }).click()
  }
  await accused.page.getByLabel('Your defence').fill('ask about their clue')
  await accused.page.getByRole('button', { name: 'Say it' }).click()
  await expect(voter.page.getByText('“ask about their clue”')).toBeVisible()
  await voter.page.getByRole('radio', { name: imposter.name }).click()
  await expect(voter.page.getByRole('radio', { name: imposter.name })).toBeChecked()
  await everyone(seats, async (page) => {
    await expect(page.getByText('The verdict: crew wins')).toBeVisible()
    await expect(page.getByText(`${accused.name} said “ask about their clue”`)).toBeVisible()
  })

  // Everyone sees the vote on the pair, and can take part.
  await host.getByRole('button', { name: 'Just right' }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByRole('button', { name: 'Just right · 1' })).toBeVisible()
  })

  // The wheel has picked next round's surprise. The host turns it down once.
  const respin = host.getByRole('button', { name: 'Nope, spin again' })
  await respin.click()
  await everyone(seats, async (page) => {
    await expect(page.getByText('Respun once. No take-backs.')).toBeVisible()
  })
  await expect(respin).toHaveCount(0)
  await host.getByRole('button', { name: 'Start next round with a new word' }).click()
  await everyone(seats, async (page) => {
    await expect(page.getByText(/^Wheel: /)).toBeVisible()
  })
  await Promise.all(seats.map((s) => s.page.context().close()))
})
