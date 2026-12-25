import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { countRound, countStep, countVisit, mayCount, sourceOf } from '../src/lib/funnel.ts'
import { databaseAddress } from '../src/lib/database-address.ts'

const shelf = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const g = globalThis as unknown as { sessionStorage: unknown; localStorage: unknown }
const set = (name: 'sessionStorage' | 'localStorage') => Object.defineProperty(g, name, { value: shelf(), configurable: true })
let sent: string[] = []
const post = (step: string, source: string) => void sent.push(`${step}:${source}`)
beforeEach(() => {
  set('sessionStorage')
  set('localStorage')
  sent = []
})

test('where a visit came from is a fixed word, whatever the address says', () => {
  assert.equal(sourceOf('invite', '?via=qr'), 'qr')
  assert.equal(sourceOf('invite', '?via=share'), 'share')
  assert.equal(sourceOf('invite', '?via=lighthouse'), 'link')
  assert.equal(sourceOf('play', '?room=ABCD'), 'link')
  assert.equal(sourceOf('play', ''), 'direct')
  assert.equal(sourceOf('tables', ''), 'tables')
  assert.equal(sourceOf('player', ''), 'profile')
})

test('each step counts once per tab and keeps the first source', () => {
  countStep('lobby', post)
  assert.deepEqual(sent, [], 'nothing before a visit')
  countVisit('invite', '?via=qr', post)
  countVisit('play', '', post)
  countStep('lobby', post)
  countStep('lobby', post)
  countRound('start', post)
  countRound('start', post)
  countRound('finish', post)
  countRound('start', post)
  countRound('start', post)
  assert.deepEqual(sent, ['visit:qr', 'lobby:qr', 'start:qr', 'finish:qr', 'rematch:qr'])
})

test('coming back on another day counts as a return', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1, 12) })
  countVisit('landing', '', post)
  set('sessionStorage')
  countVisit('landing', '', post)
  assert.deepEqual(sent, ['visit:direct', 'visit:direct'])
  t.mock.timers.setTime(Date.UTC(2026, 0, 3))
  set('sessionStorage')
  countVisit('landing', '', post)
  assert.deepEqual(sent.slice(2), ['visit:direct', 'return:direct'])
})

test('browsers that ask not to be tracked are left out', () => {
  assert.equal(mayCount({}), true)
  assert.equal(mayCount({ doNotTrack: '1' }), false)
  assert.equal(mayCount({ globalPrivacyControl: true }), false)
})

test('counting finds the database under every name its key has had, wrangler.toml included', () => {
  for (const name of ['VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY'])
    assert.deepEqual(databaseAddress({ VITE_SUPABASE_URL: 'https://db.example/', [name]: ' k ' }), { url: 'https://db.example', key: 'k' }, name)
  assert.equal(databaseAddress({ VITE_SUPABASE_URL: 'https://db.example' }), null)
  const live = Object.fromEntries([...readFileSync('wrangler.toml', 'utf8').matchAll(/^(VITE_\w+) = "(.*)"/gm)].map((m) => [m[1], m[2]]))
  assert.ok(databaseAddress(live), 'the live website knows its database')
})
