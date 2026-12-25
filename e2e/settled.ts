import type { Page } from '@playwright/test'

/** Waits for fades to end. A colour caught halfway through a change is not one anybody reads. */
export const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished)
    )
  )
