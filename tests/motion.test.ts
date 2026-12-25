import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { faceName, SECONDS } from '../src/lib/motion.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const css = read('src/index.css')

test('the lengths in the code are the lengths in the styles', () => {
  for (const [name, seconds] of Object.entries(SECONDS)) {
    assert.equal(css.match(new RegExp(`--motion-${name}: (\\d+)ms`))?.[1], String(seconds * 1000), name)
  }
})

test('the gallery lists every movement, with what is left of it at Calm', () => {
  const listed = [...read('gallery/motions.tsx').matchAll(/from: \[([^\]]*)\]/g)].flatMap((m) => [...m[1]!.matchAll(/'([^']+)'/g)].map((x) => x[1]!))
  const made = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]!)
  assert.ok(made.length > 8)
  assert.deepEqual(made.filter((name) => !listed.includes(name)), [], 'add these to gallery/motions.tsx')
  assert.deepEqual(listed.filter((name) => !name.startsWith('SPRING.') && !made.includes(name)), [], 'these are gone')
})

test('shakes, sways and flights only run at Full', () => {
  for (const name of ['idle-sway', 'blink', 'hop', 'shiver', 'seat-pulse', 'typed']) {
    const rules = [...css.matchAll(new RegExp(`([^{}]+)\\{[^{}]*animation: ${name}\\b`, 'g'))].map((m) => m[1]!)
    assert.ok(rules.length > 0 && rules.every((r) => r.includes("html[data-motion='full']")), name)
  }
})

test('screens take their springs and lengths from src/lib/motion.ts', () => {
  // Copied components with settings of their own, and shards that all fly within a tenth of a second.
  const own = ['Magnet.tsx', 'ClickSpark.tsx', 'SpotlightCard.tsx', 'DecryptedText.tsx', 'FuzzyText.tsx', 'StarBorder.tsx', 'fun/VerdictEffects.tsx', 'ui/border-beam.tsx']
  const files = ['components', 'screens'].flatMap((dir) => readdirSync(new URL(`../src/${dir}/`, import.meta.url), { recursive: true, encoding: 'utf8' }).map((f) => `src/${dir}/${f.replaceAll('\\', '/')}`))
  const loose = files.filter((f) => f.endsWith('.tsx') && !own.some((o) => f.endsWith(`components/${o}`)) && /stiffness:|duration: (?!0 )[\d.]/.test(read(f)))
  assert.deepEqual(loose, [])
})

test('a face has a name the browser accepts, whatever the id', () => {
  assert.equal(faceName('12:34 "x"'), 'face-12_34__x_')
})
