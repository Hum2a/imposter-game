import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { schoolYear, wordCount } from './helpers/reading.ts'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree, path = ''): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[path + k, v]] : flat(v, `${path}${k}.`)))
const lines = (language: string) => flat(JSON.parse(readFileSync(`src/i18n/locales/${language}.json`, 'utf8')))
// The one line only developers see.
const en = lines('en').filter(([key]) => key !== 'app.mockModeBanner')

test('an eleven-year-old can read every sentence', () => {
  assert.ok(schoolYear('Pick one word.') < 3)
  assert.ok(schoolYear('Authentication configuration requires additional verification before participation.') > 12)
  const long = en.filter(([, text]) => wordCount(text) >= 8)
  assert.ok(long.length > 300)
  const hard = long.filter(([, text]) => schoolYear(text) > 8)
  assert.deepEqual(hard.map(([key, text]) => `${key} (${schoolYear(text).toFixed(1)}): ${text}`), [])
  const average = long.reduce((sum, [, text]) => sum + schoolYear(text), 0) / long.length
  assert.ok(average < 4, `average ${average.toFixed(1)}`)
})

test('the host never talks like a manual (docs/VOICE.md)', () => {
  const stiff = /—|\b(invalid|valid|session|submitted|sync\w*|configur\w*|misconfig\w*|worker|token|jwt|env|provider|successfully|error|unavailable|instance|identity|authenticat\w*|redirect\w*|supabase|cloudflare|VITE_\w+)\b/i
  assert.deepEqual(en.filter(([, text]) => stiff.test(text)).map(([key, text]) => `${key}: ${text}`), [])
  for (const language of ['es', 'pt'])
    assert.deepEqual(lines(language).filter(([key, text]) => key !== 'app.mockModeBanner' && /—|supabase|cloudflare|worker|token|jwt|VITE_/i.test(text)), [], language)
})

test('a counted thing has a line for one and a line for more', () => {
  for (const language of ['en', 'es', 'pt']) {
    const keys = new Map(lines(language))
    for (const [key, text] of keys) {
      if (/_one$/.test(key)) assert.ok(keys.has(key.replace(/_one$/, '_other')), `${language}: ${key}`)
      // "{{count}} rounds" is wrong for 1. "Crew {{count}}" is fine.
      const counted = /\{\{count\}\} \p{L}/u.test(text) && !/_(one|other)$/.test(key)
      if (counted) assert.ok(ALWAYS_MANY.includes(key), `${language}: ${key} needs _one and _other`)
    }
  }
})
/** Never one. */
const ALWAYS_MANY = ['clock.hurry', 'rules.call', 'lobby.twoImpostersTooSmall']
