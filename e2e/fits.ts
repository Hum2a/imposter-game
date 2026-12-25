import { expect, type Page } from '@playwright/test'

/** Nothing may stick out sideways once things have landed. Names whatever does. */
export async function expectFits(page: Page, where: string) {
  const sticksOut = () =>
    page.evaluate(() => {
      const edge = document.documentElement.clientWidth
      if (document.documentElement.scrollWidth <= edge) return []
      return [...document.querySelectorAll('body *')]
        .filter((el) => el.getBoundingClientRect().right > edge + 1 && !el.closest('[aria-hidden="true"]'))
        .map((el) => `${el.tagName} "${el.textContent?.trim().slice(0, 40)}" ${el.className}`.slice(0, 160))
    })
  await expect.poll(sticksOut, { message: where, timeout: 5_000 }).toEqual([])
}
