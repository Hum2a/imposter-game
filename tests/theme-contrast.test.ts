import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { THEMES } from '../src/lib/theme.ts'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n')

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {\n`)
  assert.ok(start >= 0, `no block for ${selector}`)
  const block = css.slice(start, css.indexOf('\n}\n', start))
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(oklch\([^;/]+\));/g)].map((m) => [m[1], m[2]]))
}

function luminance(colour: string): number {
  const [l, c, h] = colour.match(/[\d.]+/g)!.map(Number) as [number, number, number]
  const a = c * Math.cos((h * Math.PI) / 180)
  const b = c * Math.sin((h * Math.PI) / 180)
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  return (
    0.2126 * clamp(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S) +
    0.7152 * clamp(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S) +
    0.0722 * clamp(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  )
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** [ink, paper, least contrast]: 4.5 for words, 3 for lines and outlines. */
const PAIRS: [string, string, number][] = [
  ['foreground', 'background', 4.5],
  ['foreground', 'card', 4.5],
  ['foreground', 'muted', 4.5],
  ['muted-foreground', 'background', 4.5],
  ['muted-foreground', 'card', 4.5],
  ['muted-foreground', 'muted', 4.5],
  ['primary-foreground', 'primary', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['destructive-foreground', 'destructive', 4.5],
  ['destructive', 'card', 4.5],
  ['stamp', 'card', 4.5],
  ['tag-foreground', 'tag', 4.5],
  ['felt-ink', 'felt', 4.5],
  ['felt-ink', 'felt-dark', 4.5],
  ['chalk', 'felt', 3],
  ['ring', 'background', 3],
  ['ring', 'card', 3],
  ['good', 'background', 4.5],
  ['good', 'card', 4.5],
  ['warn', 'background', 4.5],
  ['warn', 'card', 4.5],
]

test('black on white is 21 to 1', () => {
  assert.equal(Math.round(ratio('oklch(0 0 0)', 'oklch(1 0 0)')), 21)
})

for (const { id, group, dark } of THEMES) {
  if (id === 'system') continue
  test(`${id} is readable`, () => {
    const theme = {
      ...tokens(':root'),
      ...(dark ? tokens('.dark') : {}),
      ...(group === 'classic' ? {} : tokens(`html[data-ui-theme='${id}']`)),
    }
    const weak = PAIRS.map(([ink, paper, least]) => ({ pair: `${ink} on ${paper}`, got: ratio(theme[ink]!, theme[paper]!), least: group === 'contrast' && least === 4.5 ? 7 : least }))
      .filter(({ got, least }) => got < least)
      .map(({ pair, got, least }) => `${pair}: ${got.toFixed(2)}, needs ${least}`)
    assert.deepEqual(weak, [])
  })
}
