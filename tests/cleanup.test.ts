import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { shortOfMemory } from '../src/lib/device.ts'

/** Files whose listeners live as long as the page: set up once, from `main.tsx` or on first use. */
const AS_LONG_AS_THE_PAGE = ['src/main.tsx', 'src/lib/comfort.ts', 'src/lib/install.ts', 'src/lib/offline.ts', 'src/lib/page-speed.ts', 'src/lib/theme.ts', 'src/lib/themes.ts', 'src/sfx/engine.ts']

/** Whoever opens something closes it, in the same file. */
const PAIRS: [opens: RegExp, closes: RegExp, what: string][] = [
  [/\.addEventListener\(/, /\.removeEventListener\(/, 'listener'],
  [/setInterval\(/, /clearInterval\(/, 'interval'],
  [/requestAnimationFrame\(/, /cancelAnimationFrame\(/, 'animation frame'],
  [/new (?:Intersection|Resize|Mutation)Observer\(/, /\.disconnect\(\)/, 'observer'],
  [/URL\.createObjectURL\(/, /URL\.revokeObjectURL\(/, 'object URL'],
  [/new PartySocket\(/, /\.close\(\)/, 'socket'],
]

const files = globSync('src/**/*.{ts,tsx}').map((f) => f.replace(/\\/g, '/'))

test('everything that is opened is closed again', () => {
  const left: string[] = []
  for (const file of files) {
    if (AS_LONG_AS_THE_PAGE.includes(file)) continue
    const code = readFileSync(file, 'utf8')
    for (const [opens, closes, what] of PAIRS) if (opens.test(code) && !closes.test(code)) left.push(`${file}: ${what}`)
    // Listeners by name: each event added must also be removed.
    const events = (verb: string) => new Set([...code.matchAll(new RegExp(`\\.${verb}EventListener\\(\\s*'(\\w+)'`, 'g'))].map((m) => m[1]!))
    const removed = events('remove')
    for (const name of events('add')) if (!removed.has(name)) left.push(`${file}: listener for ${name}`)
  }
  assert.deepEqual(left, [])
})

test('the list of page-long files names real files', () => {
  for (const file of AS_LONG_AS_THE_PAGE) assert.ok(files.includes(file), file)
})

test('one copy of what must not exist twice', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, unknown> }
  for (const name of ['react', 'react-dom', 'scheduler', 'motion', 'motion-dom', 'framer-motion', 'i18next', 'partysocket', '@supabase/supabase-js']) {
    const copies = Object.keys(lock.packages).filter((p) => p === `node_modules/${name}` || p.endsWith(`/node_modules/${name}`))
    assert.ok(copies.length <= 1, `${name}: ${copies.join(', ')}. Try npm dedupe`)
  }
})

test('a page near its memory limit counts as slow', () => {
  const page = (used: number) => ({ memory: { usedJSHeapSize: used, jsHeapSizeLimit: 100 } })
  assert.equal(shortOfMemory(page(76)), true)
  assert.equal(shortOfMemory(page(70)), false)
  assert.equal(shortOfMemory({}), false)
})
