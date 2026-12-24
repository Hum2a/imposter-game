import type { Page } from '@playwright/test'

/**
 * One fresh PartyKit room per test attempt.
 * A fixed id survives in the dev server, so a retry or a second local run
 * rejoins `clue_write` and never sees Start game.
 */
export async function useFreshMockRoom(page: Page, prefix: string): Promise<void> {
  const roomId = `${prefix}-${crypto.randomUUID()}`
  await page.addInitScript((id) => {
    window.sessionStorage.setItem('imposter-mock-room', id)
  }, roomId)
}

/** Lobby settings start closed. */
export async function openMoreRules(page: Page): Promise<void> {
  await page.locator('summary', { hasText: 'More rules' }).click()
}

export async function openWords(page: Page): Promise<void> {
  await page.locator('summary', { hasText: 'Words' }).click()
}
