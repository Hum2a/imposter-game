import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import PartySocket from 'partysocket'
import { openMoreRules, openWords } from './mock-room'

/**
 * Automated accessibility audit (MUD-255): every screen, light and dark,
 * fails on serious or critical axe violations (WCAG 2 A/AA).
 * The reveal screen needs a second player; the mock auth is a single
 * identity, so a guest joins the same room over a raw PartySocket.
 */

test.use({ reducedMotion: 'reduce' })

const findings: string[] = []

async function expectNoSeriousViolations(page: Page, screen: string) {
  // A colour caught halfway through a change is not one anybody reads.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished)
    )
  )
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    // Deferred: @hum2a/playground specimen iframes are upstream sandboxed
    // content (its meta text is 2.99:1 in the reveal specimen). The host
    // page cannot restyle specimen internals; fix belongs in that package.
    .exclude('iframe')
    .analyze()
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  )
  for (const v of serious) {
    for (const node of v.nodes) {
      findings.push(
        `${screen}: ${v.impact} ${v.id} at ${node.target.join(' ')} — ${node.failureSummary?.split('\n').slice(1).join(' ') ?? v.help}`
      )
    }
  }
}

function assertNoFindings() {
  const all = findings.splice(0, findings.length)
  if (all.length > 0) {
    throw new Error(`serious/critical axe violations:\n${all.join('\n')}`)
  }
}

async function openWithTheme(page: Page, theme: 'light' | 'dark', roomId?: string) {
  await page.addInitScript(
    ({ theme: t, room }) => {
      window.localStorage.setItem('i18nextLng', 'en')
      window.localStorage.setItem('imposter-ui-theme', t)
      if (room) window.sessionStorage.setItem('imposter-mock-room', room)
    },
    { theme, room: roomId ?? null }
  )
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility (${theme})`, () => {
    test('site pages have no serious/critical violations', async ({ page }) => {
      await openWithTheme(page, theme)
      for (const path of ['/about', '/how-to-play', '/daily', '/terms', '/privacy', '/does-not-exist']) {
        await page.goto(path)
        await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 })
        await expectNoSeriousViolations(page, `${path} (${theme})`)
      }
      assertNoFindings()
    })

    test('lobby, clue write, clue reveal, voting and reveal', async ({ page }) => {
      // Five full axe scans; locally the dark run reached reveal but blew
      // the default 120s test timeout under parallel load.
      test.setTimeout(300_000)
      const roomId = `e2e-axe-${theme}-${crypto.randomUUID()}`
      await openWithTheme(page, theme, roomId)

      // Guest player over a raw socket so the round can reach reveal.
      // Default PartySocket retries, like a real client: in CI the guest
      // socket dropped after JOIN (last state stayed 'lobby' while the host
      // reached clue_write) and maxRetries: 0 meant it never recovered.
      const guest = new PartySocket({
        host: '127.0.0.1:1999',
        party: 'main',
        room: roomId,
      })
      const guestStates: { phase?: string; players?: Record<string, { isImposter?: boolean }> }[] = []
      guest.addEventListener('message', (event) => {
        try {
          guestStates.push(JSON.parse(String(event.data)))
        } catch {
          /* ignore */
        }
      })
      const guestSend = (payload: unknown) => {
        const send = () => guest.send(JSON.stringify(payload))
        if (guest.readyState === WebSocket.OPEN) send()
        else guest.addEventListener('open', send, { once: true })
      }
      // Re-JOIN after a reconnect so the server maps the new connection to
      // the guest player again. Only once the host is in: joining first
      // would make the guest the host. Registered before any queued
      // guestSend open-listeners, so JOIN lands before a queued clue/vote.
      let guestShouldJoin = false
      guest.addEventListener('open', () => {
        if (guestShouldJoin) {
          guest.send(
            JSON.stringify({ type: 'JOIN', userId: 'axe-guest', name: 'Guest', avatar: '' })
          )
        }
      })
      const waitGuestPhase = async (phase: string) => {
        await expect
          .poll(() => guestStates.at(-1)?.phase, { timeout: 30_000 })
          .toBe(phase)
      }

      try {
        await page.goto('/play')
        await expect(page.getByRole('button', { name: /Start game/i })).toBeVisible({
          timeout: 120_000,
        })
        // Axe scans are slow; give clue writing the max timer so the phase
        // cannot time out mid-scan.
        await openWords(page)
        await openMoreRules(page)
        const writeSeconds = page.getByLabel(/Seconds to write a clue/i)
        await writeSeconds.fill('120')
        await writeSeconds.blur()
        guestShouldJoin = true
        guestSend({ type: 'JOIN', userId: 'axe-guest', name: 'Guest', avatar: '' })
        await expect(page.getByText('Guest').first()).toBeVisible({ timeout: 30_000 })
        await expectNoSeriousViolations(page, `lobby (${theme})`)

        await page.getByRole('button', { name: 'Table', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Make host' })).toBeVisible()
        await expectNoSeriousViolations(page, `table menu (${theme})`)
        await page.getByRole('button', { name: 'Table', exact: true }).click()

        // The guest never says they are ready, so the host is asked first.
        await page.getByRole('button', { name: /Start game/i }).click()
        await expect(page.getByRole('alertdialog')).toBeVisible()
        await expectNoSeriousViolations(page, `start warning (${theme})`)
        await page.getByRole('button', { name: 'Start anyway' }).click()
        await expect(page.getByText(/Write your clue/i)).toBeVisible({ timeout: 30_000 })
        await expectNoSeriousViolations(page, `clue_write (${theme})`)

        await waitGuestPhase('clue_write')
        await page.getByLabel(/Clue word/i).fill('orchard')
        await page.getByRole('button', { name: /Submit clue/i }).click()
        guestSend({ type: 'SUBMIT_CLUE', text: 'citrus' })
        await waitGuestPhase('clue_reveal')
        await expect(page.getByText(/citrus/i).first()).toBeVisible({ timeout: 30_000 })
        await expectNoSeriousViolations(page, `clue_reveal (${theme})`)

        await page.getByRole('button', { name: /Call vote/i }).click()
        await waitGuestPhase('voting')
        await expectNoSeriousViolations(page, `voting (${theme})`)

        // The imposter skips and the crew accuses, so the imposter is always caught.
        const guestIsImposter = guestStates.at(-1)?.players?.['axe-guest']?.isImposter === true
        guestSend(
          guestIsImposter
            ? { type: 'CAST_VOTE', skip: true }
            : { type: 'CAST_VOTE', targetId: 'mock-user' }
        )
        await page.getByRole('radio', { name: guestIsImposter ? /Guest/i : /Vote to skip/i }).click()
        await page.getByRole('button', { name: /^Confirm/i }).click()
        await waitGuestPhase('final_guess')
        await expect(page.getByText('Final guess', { exact: true })).toBeVisible()
        await expectNoSeriousViolations(page, `final_guess (${theme})`)
        // The scan may outlast the 20s guess timer; either way the crew wins.
        if (guestIsImposter) guestSend({ type: 'SUBMIT_GUESS', text: 'nope' })
        await waitGuestPhase('reveal')
        await expect(page.getByText(/How the round unfolded/i)).toBeVisible({
          timeout: 30_000,
        })
        await expectNoSeriousViolations(page, `reveal (${theme})`)
        assertNoFindings()
      } finally {
        guest.close()
      }
    })
  })
}

test('keyboard-only: lobby to clue reveal without a mouse', async ({ page }) => {
  test.setTimeout(240_000)
  const roomId = `e2e-axe-kb-${crypto.randomUUID()}`
  await openWithTheme(page, 'light', roomId)
  await page.goto('/play')
  await expect(page.getByRole('button', { name: /Start game/i })).toBeVisible({
    timeout: 120_000,
  })

  const tabUntil = async (label: RegExp, maxTabs = 80) => {
    for (let i = 0; i < maxTabs; i++) {
      await page.keyboard.press('Tab')
      const active = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null
        return el
          ? `${el.getAttribute('aria-label') ?? ''} ${el.textContent ?? ''} ${el.id ?? ''}`
          : ''
      })
      if (label.test(active)) return
    }
    throw new Error(`never tabbed to ${label}`)
  }

  await tabUntil(/Start game/i)
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Write your clue/i)).toBeVisible({ timeout: 30_000 })
  await tabUntil(/clue-input/i)
  await page.keyboard.type('orchard')
  await page.keyboard.press('Enter') // submits the clue
  await expect(page.getByText(/Clues revealed/i)).toBeVisible({ timeout: 30_000 })
  await tabUntil(/Call vote/i)
  await page.keyboard.press('Enter')
  await expect(page.getByText(/Who is the imposter|Voting/i).first()).toBeVisible({
    timeout: 30_000,
  })
})
