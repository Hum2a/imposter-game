import { expect, test } from '@playwright/test'
import { holdStill, openStill, SCREENS, stillTables, SURFACES } from './still-page'

/** Phone, Discord's panel, computer and television: everything fits, and a finger can hit every button. */
let tables: Record<string, unknown> = {}
test.beforeAll(() => {
  tables = stillTables()
})

for (const [size, viewport] of Object.entries(SURFACES)) {
  test(`${size}: nothing sticks out sideways`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await holdStill(page, 'light')
    for (const screen of SCREENS) {
      await openStill(page, screen, tables)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), screen).toBeLessThanOrEqual(0)
      // The page cuts off glows, so look at the things themselves too.
      const out = await page.locator('body *:visible').evaluateAll((all) =>
        all.flatMap((el) => {
          const { left, right } = el.getBoundingClientRect()
          if ((left >= -1 && right <= innerWidth + 1) || el.closest('[aria-hidden=true], .sr-only')) return []
          return [`${el.tagName} "${(el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(left)} to ${Math.round(right)}`]
        })
      )
      expect.soft(out, screen).toEqual([])
    }
  })
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: SURFACES.phone })
  test('buttons, boxes and menus are at least 44 pixels high', async ({ page }) => {
    await holdStill(page, 'light')
    for (const screen of SCREENS) {
      await openStill(page, screen, tables)
      const small = await page.locator('button:visible, select:visible, input:visible, [role=button]:visible').evaluateAll((all) =>
        all.flatMap((el) => {
          // A switch, and a box with words beside it, reach further than they look.
          const reach = el.matches('[role=switch]') ? 12 : 0
          const area = el.matches('[type=checkbox],[type=radio],.sr-only') ? (el.closest('label') ?? el) : el
          const { width, height } = area.getBoundingClientRect()
          return height + reach < 43.5 || width < 43.5 ? [`${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(width)}x${Math.round(height)}`] : []
        })
      )
      expect.soft(small, screen).toEqual([])
    }
  })
})
