import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'

import { applyUiTheme, THEMES } from '../src/lib/theme.ts'
import { START_SCRIPT } from '../src/lib/themes.ts'

/** A page with one saved theme, on a device that wants `dark` or more contrast. */
function page(saved: string | null, dark: boolean, contrast: boolean) {
  const seen = { theme: null as string | null, dark: false }
  const documentElement = {
    setAttribute: (_: string, value: string) => void (seen.theme = value),
    removeAttribute: () => void (seen.theme = null),
    classList: { toggle: (name: string, on: boolean) => void (name === 'dark' && (seen.dark = on)) },
  }
  const matchMedia = (query: string) => ({ matches: query.includes('contrast') ? contrast : dark })
  const world = { location: { pathname: '/', search: '' }, document: { documentElement }, matchMedia, window: { matchMedia }, localStorage: { getItem: (key: string) => (key === 'imposter-ui-theme' ? saved : null) } }
  return { seen, world }
}

test('the first paint has the same theme as the rest of the page', () => {
  for (const saved of [null, 'nonsense', ...THEMES.map((x) => x.id)]) {
    for (const [dark, contrast] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const first = page(saved, dark, contrast)
      vm.runInNewContext(START_SCRIPT, first.world)
      const later = page(saved, dark, contrast)
      Object.assign(globalThis, later.world)
      applyUiTheme()
      assert.deepEqual(first.seen, later.seen, `${saved}, dark ${dark}, contrast ${contrast}`)
      if (contrast && (saved === null || saved === 'system')) assert.equal(first.seen.theme, dark ? 'contrast-dark' : 'contrast-light')
    }
  }
})
