import { expect, test } from '@playwright/test'
import { openMoreRules } from './mock-room'

test('host picks a preset, tweaks it to Custom and gets it back in the next room', async ({
  browser,
}) => {
  const room = `e2e-preset-${crypto.randomUUID()}`
  const open = async (context: Awaited<ReturnType<typeof browser.newContext>>, id: string, name: string) => {
    const page = await context.newPage()
    await page.addInitScript(
      ([r, n]) => {
        window.localStorage.setItem('i18nextLng', 'en')
        window.sessionStorage.setItem('imposter-mock-room', r!)
        window.sessionStorage.setItem('imposter-mock-player', n!)
      },
      [id, name]
    )
    await page.goto('/play')
    return page
  }
  const hostContext = await browser.newContext()
  const guestContext = await browser.newContext()
  const host = await open(hostContext, room, 'Ada')
  const pick = (name: string) => host.getByRole('button', { name, exact: true })
  await expect(pick('Classic')).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 })
  const guest = await open(guestContext, room, 'Grace')
  await expect(guest.getByText('Rules: Classic')).toBeVisible({ timeout: 30_000 })

  await pick('Hardcore').click()
  await expect(pick('Hardcore')).toHaveAttribute('aria-pressed', 'true')
  await openMoreRules(host)
  await expect(host.getByRole('switch', { name: 'Category only' })).toBeChecked()
  await expect(host.getByLabel(/Seconds to write a clue/i)).toHaveValue('15')
  await expect(guest.getByText('Rules: Hardcore')).toBeVisible()

  await host.getByRole('switch', { name: 'Final guess' }).click()
  await expect(pick('Hardcore')).toHaveAttribute('aria-pressed', 'false')
  await expect(guest.getByText('Rules: Custom')).toBeVisible()
  await pick('Family').click()
  await expect(guest.getByText('Rules: Family')).toBeVisible()
  await host.close()

  const next = await open(hostContext, `${room}-next`, 'Ada')
  await expect(next.getByRole('button', { name: 'Family', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
    { timeout: 30_000 }
  )
  await hostContext.close()
  await guestContext.close()
})
