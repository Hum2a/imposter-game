import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  emptyTableList,
  HIDE_MS,
  listTables,
  PUBLIC_SEATS,
  putTable,
  REFRESH_MS,
  REPORTS_TO_HIDE,
  reportTable,
  STALE_MS,
  TABLE_LANGUAGES,
  tidy,
  type PublicTable,
} from '../server/src/table-list.ts'
import { LANGUAGES } from '../src/i18n/languages.ts'
import { PUBLIC_SEATS as CLIENT_SEATS, quickSeat } from '../src/lib/public-tables.ts'
import { disconnect, join, makeRoom, send, startWithWords, submitAllClues, type Room } from './helpers/room-harness.ts'

const { handleTables, TableDirectory } = await import('../server/src/tables.ts')

const table = (code: string, over: Partial<PublicTable> = {}): PublicTable => ({
  code, host: 'Ada', players: 3, packId: 'default', language: 'en', playing: false, ...over,
})

test('the list puts free seats first, forgets silent tables and never grows without end', () => {
  let data = emptyTableList()
  putTable(data, 'AAAA', table('AAAA', { players: 2 }), 0)
  putTable(data, 'BBBB', table('BBBB', { players: 6 }), 0)
  putTable(data, 'CCCC', table('CCCC', { players: 8, playing: true }), 0)
  putTable(data, 'DDDD', table('DDDD', { players: PUBLIC_SEATS }), 0)
  assert.deepEqual(listTables(data).map((t) => t.code), ['BBBB', 'AAAA', 'DDDD', 'CCCC'])
  assert.deepEqual(Object.keys(listTables(data)[0]!).sort(), ['code', 'host', 'language', 'packId', 'players', 'playing'])
  assert.equal(quickSeat(listTables(data))?.code, 'BBBB')
  assert.equal(quickSeat([table('X', { playing: true }), table('Y', { players: PUBLIC_SEATS })]), null)
  assert.equal(CLIENT_SEATS, PUBLIC_SEATS)
  assert.deepEqual(TABLE_LANGUAGES, LANGUAGES)

  putTable(data, 'AAAA', table('AAAA'), STALE_MS - 1)
  data = tidy(data, STALE_MS)
  assert.deepEqual(Object.keys(data.tables), ['AAAA'])
  assert.ok(REFRESH_MS * 2 < STALE_MS, 'one missed check-in is forgiven')

  for (let i = 0; i < 400; i++) putTable(data, `T${i}`, table(`T${i}`), 0)
  assert.equal(Object.keys(data.tables).length, 300)
  assert.equal(putTable(data, '__proto__', table('x'), 0), false)
})

test('enough different people hide a table for a day, and one person cannot', () => {
  let data = emptyTableList()
  putTable(data, 'AAAA', table('AAAA'), 0)
  for (let i = 0; i < 5; i++) assert.equal(reportTable(data, { code: 'AAAA', who: 'one', reason: 'chat' }, 0), 'ok')
  assert.equal(data.reports.length, 1)
  assert.equal(listTables(data).length, 1)
  for (let i = 1; i < REPORTS_TO_HIDE; i++) reportTable(data, { code: 'AAAA', who: `p${i}`, reason: 'chat' }, 0)
  assert.equal(listTables(data).length, 0)
  assert.equal(putTable(data, 'AAAA', table('AAAA'), 1), false, 'it cannot list itself again')
  assert.equal(reportTable(data, { code: 'NOPE', who: 'one', reason: 'chat' }, 0), 'unknown')
  for (let i = 0; i < 20; i++) putTable(data, `B${i}`, table(`B${i}`), 0)
  const spree = Array.from({ length: 20 }, (_, i) => reportTable(data, { code: `B${i}`, who: 'angry', reason: 'other' }, 0))
  assert.equal(spree.filter((r) => r === 'ok').length, 10)
  data = tidy(data, HIDE_MS)
  assert.equal(putTable(data, 'AAAA', table('AAAA'), HIDE_MS), true, 'back after a day')
  assert.deepEqual(data.reports, [])
})

function directory() {
  const store = new Map<string, unknown>()
  let queue: Promise<unknown> = Promise.resolve()
  const ctx = {
    storage: { get: async (k: string) => structuredClone(store.get(k)), put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)) },
    // One at a time, as the real one does.
    blockConcurrencyWhile: (work: () => Promise<unknown>) => (queue = queue.then(work)),
  }
  const stub = new TableDirectory(ctx as never, {} as never)
  return { store, stub, env: { Tables: { idFromName: () => 'all', get: () => stub } } as never }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

test('the web side lists, takes reports and refuses nonsense', async () => {
  const { store, stub, env } = directory()
  await stub.put('AAAA', table('AAAA'))
  const call = async (path: string, init?: RequestInit, e = env) => {
    const res = await handleTables(new Request(`https://x.test${path}`, init), e)
    return res && { status: res.status, body: res.status === 204 ? null : await res.json() }
  }
  assert.deepEqual(await call('/tables'), { status: 200, body: { on: true, tables: [table('AAAA')] } })
  assert.equal(await call('/parties/main/lobby-AAAA'), null)
  assert.equal((await call('/tables', { method: 'POST' }))!.status, 405)
  assert.equal((await call('/tables/report', { method: 'OPTIONS' }))!.status, 204)
  const report = (body: string, ip = '203.0.113.7') =>
    call('/tables/report', { method: 'POST', body, headers: { 'CF-Connecting-IP': ip } })
  for (const bad of ['', 'null', '[]', '{"code":5}', '{"code":"AAAA","reason":"x"}', '{"code":"__proto__","reason":"chat"}', 'x'.repeat(5000)]) {
    assert.equal((await report(bad))!.status, 400, bad.slice(0, 30))
  }
  assert.equal((await report('{"code":"ZZZZ","reason":"chat"}'))!.status, 404)
  assert.equal((await report('{"code":"AAAA","reason":"chat"}'))!.status, 200)
  assert.ok(!JSON.stringify([...store]).includes('203.0.113.7'), 'the address is never kept')
  await report('{"code":"AAAA","reason":"chat"}', '203.0.113.8')
  await report('{"code":"AAAA","reason":"names"}', '203.0.113.9')
  assert.deepEqual((await call('/tables'))!.body, { on: true, tables: [] })
  store.set('tables:v1', { tables: {}, hidden: {}, reports: [] })
  assert.deepEqual((await call('/tables'))!.body, { on: true, tables: [] }, 'a list saved by an older version')
  const off = { ...(env as object), PUBLIC_TABLES: 'false' } as never
  assert.deepEqual((await call('/tables', undefined, off))!.body, { on: false, tables: [] })
})

async function publicRoom(t: { after: (f: () => void) => void }, name = 'lobby-ABCD23') {
  const dir = directory()
  const room: Room = makeRoom(dir.env)
  room.name = name
  t.after(() => clearTimeout(room.listTimer))
  const conns = new Map()
  for (const id of ['ada', 'bob', 'cat']) conns.set(id, await join(room, id))
  return { dir, room, conns, list: async () => (await settle(), dir.stub.list()) }
}

test('a host lists a table, it keeps up with the room, and comes off again', async (t) => {
  const { room, conns, list } = await publicRoom(t)
  const host = conns.get('ada')
  assert.deepEqual(await list(), [], 'private to begin with')
  await send(room, conns.get('bob'), { type: 'SET_PUBLIC_TABLE', on: true })
  assert.deepEqual(await list(), [], 'only the host may')
  await send(room, host, { type: 'SET_PUBLIC_TABLE', on: true, language: 'pt' })
  assert.deepEqual(await list(), [{ code: 'ABCD23', host: 'ada', players: 3, packId: room.state.wordPackId, language: 'pt', playing: false }])
  assert.deepEqual(conns.get('bob').lastState().publicTable, { language: 'pt' }, 'everybody at the table can tell')

  await startWithWords(room, conns)
  assert.equal((await list())[0]!.playing, true)
  assert.ok(!JSON.stringify(await list()).match(/apple|orange|imposter/i))
  await send(room, conns.get('bob'), { type: 'SUBMIT_CLUE', text: 'shit' })
  assert.notEqual(room.privateClues.bob, 'shit', 'rude words are blocked in public')
  await submitAllClues(room, conns)

  await send(room, host, { type: 'SET_PUBLIC_TABLE', on: false })
  assert.deepEqual(await list(), [], 'off the list mid-round')
  await send(room, host, { type: 'SET_PUBLIC_TABLE', on: true })
  assert.deepEqual(await list(), [], 'and only back on from the lobby')
})

test('a reported table goes private, and an empty one is forgotten', async (t) => {
  const { dir, room, conns, list } = await publicRoom(t)
  await send(room, conns.get('ada'), { type: 'SET_PUBLIC_TABLE', on: true })
  await list()
  for (const ip of ['1', '2', '3']) await dir.stub.report('ABCD23', ip, 'chat')
  await join(room, 'dot')
  await settle()
  assert.equal(room.state.publicTable, null)

  const other = await publicRoom(t, 'lobby-WXYZ23')
  await send(other.room, other.conns.get('ada'), { type: 'SET_PUBLIC_TABLE', on: true })
  assert.equal((await other.list()).length, 1)
  clearTimeout(other.room.listTimer)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const conn of other.conns.values()) disconnect(other.room, conn)
  t.mock.timers.tick(60_000)
  t.mock.timers.reset()
  assert.deepEqual(await other.list(), [])
  assert.equal(other.room.state.publicTable, null)
})

test('Discord rooms and rude host names stay out of the list', async (t) => {
  const discord = await publicRoom(t, 'channel-12345')
  await send(discord.room, discord.conns.get('ada'), { type: 'SET_PUBLIC_TABLE', on: true })
  assert.deepEqual(await discord.list(), [])
  assert.equal(discord.room.state.publicTable, null)
  const rude = await publicRoom(t)
  rude.room.state.players.ada.name = 'Shit Head'
  await send(rude.room, rude.conns.get('ada'), { type: 'SET_PUBLIC_TABLE', on: true })
  assert.equal((await rude.list())[0]!.host, 'Guest')
})
