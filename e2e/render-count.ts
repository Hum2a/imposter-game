import type { Page } from '@playwright/test'

/**
 * Counts how many components React draws, in the real build: React tells a browser add-on about every change,
 * and this stands in for the add-on. Call before opening the page.
 */
export async function countRenders(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Fiber = { tag: number; flags: number; alternate: Fiber | null; child: Fiber | null; sibling: Fiber | null }
    const seen = { commits: 0, drawn: 0 }
    const DREW = 1
    const COMPONENTS = [0, 1, 11, 14, 15]
    const walk = (now: Fiber | null) => {
      for (let f = now; f; f = f.sibling) {
        if (COMPONENTS.includes(f.tag) && f.flags & DREW) seen.drawn++
        // The same children as last time means React stopped here.
        if (!f.alternate || f.child !== f.alternate.child) walk(f.child)
      }
    }
    Object.assign(window, {
      __renders: seen,
      __REACT_DEVTOOLS_GLOBAL_HOOK__: {
        supportsFiber: true,
        renderers: new Map(),
        inject: () => 1,
        onCommitFiberUnmount() {},
        onPostCommitFiberRoot() {},
        onCommitFiberRoot(_: number, root: { current: Fiber }) {
          seen.commits++
          walk(root.current)
        },
      },
    })
  })
}

export const renders = (page: Page) => page.evaluate(() => ({ ...(window as unknown as { __renders: { commits: number; drawn: number } }).__renders }))
