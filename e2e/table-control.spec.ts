import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'

/** Ready checks and host tools, between separate browsers and the real local party worker. */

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

test('the host sees who is ready and is warned before starting without them', async ({ browser }) => {
  const room = `e2e-ready-${crypto.randomUUID()}`
  const host = await sit(browser, room, 'Ada')
  const start = host.getByRole('button', { name: /^Start game/i })
  await expect(start).toBeVisible({ timeout: 120_000 })
  const [grace, linus] = await Promise.all([
    sit(browser, room, 'Grace'),
    sit(browser, room, 'Linus'),
  ])
  await expect(host.getByText('1 of 3 ready')).toBeVisible()
  await grace.getByRole('button', { name: 'I’m ready' }).click()
  await expect(host.getByText('2 of 3 ready')).toBeVisible()

  await start.click()
  const dialog = host.getByRole('alertdialog')
  await expect(dialog).toContainText('Not ready yet: Linus')
  await dialog.getByRole('button', { name: 'Wait for them' }).click()
  await expect(start).toBeVisible()

  await linus.getByRole('button', { name: 'I’m ready' }).click()
  await expect(host.getByText('Everyone’s ready!')).toBeVisible()
  await start.click()
  await expect(host.locator('#game').getByText(/Write your clue/i)).toBeVisible()
  await Promise.all([host, grace, linus].map((p) => p.context().close()))
})

test('host tools: hand over, remove and ban, each after a question', async ({ browser }) => {
  const room = `e2e-host-${crypto.randomUUID()}`
  const ada = await sit(browser, room, 'Ada')
  await expect(ada.getByRole('button', { name: /^Start game/i })).toBeVisible({ timeout: 120_000 })
  const [grace, linus] = await Promise.all([
    sit(browser, room, 'Grace'),
    sit(browser, room, 'Linus'),
  ])
  await expect(ada.getByText('Players (3)')).toBeVisible()
  const act = async (host: Page, name: string, action: string) => {
    const row = host.getByRole('listitem', { name, exact: true })
    await row.getByRole('button', { name: action, exact: true }).click()
    await host.getByRole('alertdialog').getByRole('button', { name: action, exact: true }).click()
  }

  await expect(grace.getByRole('button', { name: 'Table', exact: true })).toHaveCount(0)
  await ada.getByRole('button', { name: 'Table', exact: true }).click()
  await act(ada, 'Grace', 'Make host')
  await expect(grace.getByRole('button', { name: /^Start game/i })).toBeVisible()
  await expect(ada.getByText('Ada made Grace the host')).toBeVisible()

  await grace.getByRole('button', { name: 'Table', exact: true }).click()
  await act(grace, 'Linus', 'Remove')
  await expect(linus.getByText('The host removed you')).toBeVisible()
  await linus.getByRole('button', { name: 'Join again' }).click()
  await expect(grace.getByText('Players (3)')).toBeVisible()

  await act(grace, 'Linus', 'Ban')
  await expect(linus.getByText('You’re banned from this room')).toBeVisible()
  await linus.reload()
  await expect(linus.getByText('You’re banned from this room')).toBeVisible()
  await expect(grace.getByText('Players (2)')).toBeVisible()
  await expect(ada.getByText('Grace banned Linus')).toBeVisible()
  await Promise.all([ada, grace, linus].map((p) => p.context().close()))
})
