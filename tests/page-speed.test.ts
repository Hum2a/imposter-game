import assert from 'node:assert/strict'
import { register } from 'node:module'
import { before, test } from 'node:test'
import type { PGlite } from '@electric-sql/pglite'
import { gradeOf, readSpeed } from '../server/src/speed-report.ts'
import { deviceClass, noteSeat, noteSpeed, sendSpeed, setSpeedScreen } from '../src/lib/page-speed.ts'
import { makeDatabase } from './helpers/database.ts'

register('./helpers/partyserver-stub-loader.mjs', import.meta.url)
const { handleSpeed } = await import('../server/src/speed.ts')

let db: PGlite
before(async () => {
  db = await makeDatabase()
})
const rows = async <T>(sql: string) => (await db.query<T>(sql)).rows

test('grades follow the limits', () => {
  assert.deepEqual([2_500, 2_501, 4_001].map((ms) => gradeOf('LCP', ms)), ['good', 'fair', 'poor'])
  assert.deepEqual([0, 0.2, 0.3].map((v) => gradeOf('CLS', v)), ['good', 'fair', 'poor'])
  assert.deepEqual([deviceClass(true, true), deviceClass(false, true), deviceClass(false, false)], ['weak', 'phone', 'computer'])
})

test('a visit is sent once, with grades and no numbers, and not for people who asked not to be counted', (t) => {
  const page = { matchMedia: () => ({ matches: false }), location: { hostname: 'imposter-game.site' } }
  const nav: { doNotTrack?: string } = { doNotTrack: '1' }
  Object.defineProperty(globalThis, 'window', { value: page, configurable: true })
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true })
  t.after(() => Reflect.deleteProperty(globalThis, 'window'))
  const sent: unknown[] = []
  setSpeedScreen('landing')
  noteSpeed('LCP', 1_234)
  setSpeedScreen('lobby')
  noteSeat(5_000)
  noteSeat(90_000)
  noteSpeed('INP', 100)
  setSpeedScreen('game')
  noteSpeed('INP', 600)
  sendSpeed((r) => sent.push(r))
  assert.equal(sent.length, 0)
  delete nav.doNotTrack
  sendSpeed((r) => sent.push(r))
  sendSpeed((r) => sent.push(r))
  assert.deepEqual(sent, [{ device: 'computer', place: 'web', seen: ['LCP:landing:good', 'SEAT:lobby:fair', 'INP:game:poor'] }])
})

test('the server passes on only lines it knows', async (t) => {
  const saved: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    saved.push(JSON.parse(init.body as string))
    return new Response('')
  })
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'public' }
  const post = async (body: string) => (await handleSpeed(new Request('https://x.test/party/speed', { method: 'POST', body }), env))?.status
  assert.equal(await post(JSON.stringify({ device: 'phone', place: 'web', seen: ['SEAT:lobby:good', 'Ada was here', 7] })), 204)
  assert.deepEqual(saved, [{ p_device: 'phone', p_place: 'discord', p_seen: ['SEAT:lobby:good'] }])
  for (const bad of ['', 'null', '{"device":"fridge","seen":["LCP:game:good"]}', '{"device":"phone","seen":["x"]}', 'x'.repeat(600)]) assert.equal(await post(bad), 400, bad.slice(0, 20))
  assert.equal(readSpeed('[]'), null)
  assert.equal(await handleSpeed(new Request('https://x.test/tables'), env), null)
})

test('the database adds up grades and leaves nonsense out', async () => {
  for (let i = 0; i < 3; i++) await db.query(`select public.count_speed('phone', 'web', '{LCP:landing:good,CLS:lobby:poor,Ada}')`)
  await db.query(`select public.count_speed('weak', 'discord', '{LCP:landing:poor}')`)
  await assert.rejects(db.query(`select public.count_speed('fridge', 'web', '{LCP:landing:good}')`))
  assert.deepEqual(
    await rows(`select cut, value, visits::int, good_pct from public.v_speed_weekly where metric = 'LCP' order by cut, value`),
    [
      { cut: 'all', value: 'all', visits: 4, good_pct: 75 },
      { cut: 'device', value: 'phone', visits: 3, good_pct: 100 },
      { cut: 'device', value: 'weak', visits: 1, good_pct: 0 },
      { cut: 'place', value: 'discord', visits: 1, good_pct: 0 },
      { cut: 'place', value: 'web', visits: 3, good_pct: 100 },
    ]
  )
})

test('an alert when a screen got clearly slower, and silence for small or quiet changes', async () => {
  const add = (screen: string, ago: number, good: number, poor: number) =>
    db.exec(`insert into public.speed_daily (day, metric, screen, device, place, grade, total) values
      ((now() at time zone 'utc')::date - ${ago}, 'INP', '${screen}', 'phone', 'web', 'good', ${good}),
      ((now() at time zone 'utc')::date - ${ago}, 'INP', '${screen}', 'phone', 'web', 'poor', ${poor})`)
  await add('game', 20, 90, 10)
  await add('game', 2, 60, 40)
  await add('lobby', 20, 90, 10)
  await add('lobby', 2, 78, 22)
  await add('landing', 20, 9, 1)
  await add('landing', 2, 1, 9)
  assert.deepEqual(await rows('select * from public.speed_alerts()'), [{ speed_alerts: 'web: INP got worse on the game screen' }])
})
