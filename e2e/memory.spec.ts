import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'
import { alive, heapSnapshot, held, watchLeaks, type Held } from './leaks'
import { useFreshMockRoom } from './mock-room'

/** Whole rounds between the two measurements. The first ones fetch code and fill caches, which is not a leak. */
const WARM_UP = 2
const ROUNDS = Number(process.env.LEAK_ROUNDS ?? 4)
/** How much more a page may hold after those rounds. docs/MEMORY.md */
const MORE: Held = { heapMB: 1.5, nodes: 250, detached: 60, listeners: 25, documents: 0, canvases: 1, sockets: 0, sounds: 0, intervals: 0, urls: 0 }

async function sitDown(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'en')
    localStorage.setItem('imposter_sound', JSON.stringify({ on: true }))
  })
  await page.goto('/play')
  await expect(page.getByRole('button', { name: /^Start game/i })).toBeVisible({ timeout: 60_000 })
}

/** While one screen changes into the next the page takes no presses. Once that never ended. */
const settled = (page: Page) =>
  page.waitForFunction(() => !(document as unknown as { activeViewTransition?: unknown }).activeViewTransition, undefined, { timeout: 2_000 })

async function playRound(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Start game/i }).click()
  await settled(page)
  await page.getByRole('textbox', { name: 'Clue word' }).fill('thing')
  await page.getByRole('button', { name: 'Submit clue' }).click()
  await expect(page.getByText('Everyone’s clues')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Call vote', exact: true }).click()
  await page.getByRole('radio', { name: /\(bot\) to vote for/ }).first().click()
  await page.getByRole('button', { name: /^Confirm vote/ }).click()
  const back = page.getByRole('button', { name: /^Back to lobby/ })
  const over = await back.waitFor({ timeout: 45_000 }).then(() => true, () => false)
  if (over) await back.click()
  else {
    // The table skipped the vote and went back to clues.
    await page.getByRole('button', { name: 'End match' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'End match' }).click()
  }
  await expect(page.getByRole('button', { name: /^Start game/i })).toBeVisible()
  await settled(page)
}

test('rounds do not pile up in memory', async ({ page }) => {
  test.setTimeout(120_000 + (WARM_UP + ROUNDS) * 40_000)
  await useFreshMockRoom(page, 'e2e-memory')
  const cdp = await watchLeaks(page)
  await sitDown(page)
  for (const count of [2, 3, 4, 5]) {
    await page.getByRole('button', { name: 'Add a bot' }).click()
    await expect(page.getByText(`Players (${count})`)).toBeVisible()
  }
  for (let n = 0; n < WARM_UP; n++) await playRound(page)
  await page.waitForTimeout(3000)
  const before = await held(cdp)
  for (let n = 0; n < ROUNDS; n++) await playRound(page)
  await page.waitForTimeout(3000)
  const after = await held(cdp)
  console.log(`before ${JSON.stringify(before)}\nafter  ${JSON.stringify(after)}`)

  const grew = (Object.keys(MORE) as (keyof Held)[]).filter((k) => after[k] - before[k] > MORE[k])
  if (grew.length > 0) {
    await test.info().attach('what-grew.json', { body: JSON.stringify({ before, after, allowed: MORE }, null, 2), contentType: 'application/json' })
    await test.info().attach('open-in-chrome-memory-tab.heapsnapshot', { body: await heapSnapshot(cdp), contentType: 'application/json' })
  }
  expect(grew, `before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`).toEqual([])
})

test('losing the line again and again leaves one line and one seat', async ({ page }) => {
  test.setTimeout(120_000)
  await useFreshMockRoom(page, 'e2e-lines')
  const cdp = await watchLeaks(page)
  const lines: WebSocketRoute[] = []
  let joins = 0
  await page.routeWebSocket(/\/parties\//, (ws) => {
    lines.push(ws)
    const server = ws.connectToServer()
    ws.onMessage((m) => {
      if (String(m).includes('"JOIN"')) joins++
      server.send(m)
    })
  })
  await sitDown(page)
  const lose = async (times: number) => {
    for (let n = 0; n < times; n++) {
      const seats = joins
      await lines.at(-1)!.close()
      await expect.poll(() => joins, { timeout: 20_000 }).toBe(seats + 1)
    }
    // The browser keeps a closed line, and what listened to it, for about ten more seconds.
    await expect.poll(() => alive(cdp, 'WebSocket.prototype'), { timeout: 30_000 }).toBe(1)
  }
  // The first few bring in the notice that says so.
  await lose(4)
  const before = await held(cdp)
  await lose(5)
  await expect(page.getByRole('button', { name: /^Start game/i })).toBeEnabled()
  await expect(page.locator('#game').getByText('Players (1)')).toBeVisible()
  const after = await held(cdp)
  console.log(`before ${JSON.stringify(before)}\nafter  ${JSON.stringify(after)}`)
  expect(lines.length, 'one line at a time').toBe(10)
  expect(after.sockets).toBe(1)
  expect(after.listeners - before.listeners).toBeLessThanOrEqual(5)
  expect(after.intervals).toBe(before.intervals)
})
