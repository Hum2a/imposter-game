import assert from 'node:assert/strict'
import { test } from 'node:test'

import { connect, disconnect, join, makeRoom, seatKeyFor, send, startWithWords, type FakeConnection, type Room } from './helpers/room-harness.ts'
import { BLOCK_MS, emptyTableList, HIDE_MS, isBlocked, reportPerson, tidy } from '../server/src/table-list.ts'
import { SWAPPED_NAME, textFailsProfanityFilter } from '../server/src/word-profanity.ts'

const { FROM_HEADER, knocksTooOften, networkAddress, withAddress } = await import('../server/src/door.ts')
const { TableDirectory } = await import('../server/src/tables.ts')

const knock = (path: string, headers: Record<string, string>) => new Request(`https://party.test${path}`, { headers })
const DISCORD = 'https://123456.discordsays.com'

test('the door counts by address, and Discord cannot be used as a disguise', async () => {
  const ip = { 'CF-Connecting-IP': '203.0.113.7' }
  assert.equal(networkAddress(knock('/parties/main/lobby-ABCD', ip)), '203.0.113.7')
  assert.equal(networkAddress(knock('/parties/main/i-99-gc-1', { ...ip, Origin: DISCORD })), '', 'a shared proxy')
  assert.equal(networkAddress(knock('/parties/main/lobby-ABCD', { ...ip, Origin: DISCORD })), '203.0.113.7')
  assert.equal(networkAddress(knock('/parties/main/lobby-ABCD', {})), '')
  assert.equal(withAddress(knock('/parties/main/lobby-ABCD', { ...ip, [FROM_HEADER]: 'liar' })).headers.get(FROM_HEADER), '203.0.113.7')
  assert.equal(withAddress(knock('/parties/main/x', { [FROM_HEADER]: 'liar' })).headers.get(FROM_HEADER), '')

  const keys: string[] = []
  const limiter = { limit: async ({ key }: { key: string }) => ({ success: keys.push(key) <= 2 }) }
  const again = () => knocksTooOften(knock('/tables', ip), limiter)
  assert.deepEqual([await again(), await again(), await again()], [false, false, true])
  assert.deepEqual(new Set(keys), new Set(['203.0.113.7']))
  assert.equal(await knocksTooOften(knock('/tables', ip), undefined), false)
  assert.equal(await knocksTooOften(knock('/tables', ip), { limit: () => Promise.reject(new Error('down')) }), false, 'a broken limiter lets people play')
})

test('a flood is ignored, and playing resumes when it stops', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 })
  const room: Room = makeRoom()
  const conn = await join(room, 'ada')
  for (let i = 0; i < 300; i++) await send(room, conn, { type: 'SET_READY', ready: i % 2 === 0 })
  assert.ok(conn.sent.length < 130, `${conn.sent.length} answers`)
  await send(room, conn, { type: 'SET_INVITE_PREVIEW', on: false })
  assert.equal(room.state.invitePreview, true)
  t.mock.timers.tick(10_000)
  await send(room, conn, { type: 'SET_INVITE_PREVIEW', on: false })
  assert.equal(room.state.invitePreview, false)
  const before = conn.sent.length
  await send(room, conn, { type: 'SET_INVITE_PREVIEW', on: true, junk: 'x'.repeat(20_000) })
  assert.equal(conn.sent.length, before, 'huge messages are dropped')
})

test('the word check sees through the usual tricks and leaves innocent words alone', () => {
  for (const rude of ['fuck', 'FUCKING', 'fuuuck', 'Mr Fucker', 'sh1t', '$hit', 'b!tch', 'f u c k', 'f.u.c.k', 'BigDick', 'big_dick', 'xX_cunts_Xx', 'Cabrón', 'cabron', 'coño', 'Caralho', 'dicks', 'motherfucker', 'shit!']) {
    assert.equal(textFailsProfanityFilter(rude), true, rude)
  }
  for (const fine of ['Scunthorpe', 'Hancock', 'Dickson', 'cockerel', 'peacock', 'shiitake', 'shitake', 'Matsushita', 'classic', 'cono', 'cocktail', 'assassin', 'A B', 'J. R. R. Tolkien', 'R2D2', 'Player 1', '7up', 'grape', 'João', 'Zoë!', '李雷', '🍕', '']) {
    assert.equal(textFailsProfanityFilter(fine), false, fine)
  }
})

test('three people at two tables block somebody, longer the second time', () => {
  let data = emptyTableList()
  const report = (who: string, code: string, now = 0, target = ['ip', 'key']) => reportPerson(data, { code, who, target }, now)
  for (const who of ['a', 'b', 'c', 'd']) assert.equal(report(who, 'AAAA'), 'ok', 'one table falling out is not enough')
  assert.equal(report('a', 'BBBB'), 'ok', 'the same person again is not another person')
  assert.equal(report('e', 'BBBB'), 'blocked')
  assert.ok(isBlocked(data, ['key'], 0) && isBlocked(data, ['ip', 'other'], 0), 'either id is enough')
  assert.ok(!isBlocked(data, ['a'], 0) && !isBlocked(data, ['__proto__'], 0))
  assert.ok(!isBlocked(data, ['ip'], BLOCK_MS[0]))

  data = tidy(data, 2 * HIDE_MS)
  report('a', 'AAAA', 2 * HIDE_MS, ['key'])
  report('b', 'AAAA', 2 * HIDE_MS, ['key'])
  assert.equal(report('c', 'BBBB', 2 * HIDE_MS, ['key']), 'blocked')
  assert.ok(isBlocked(data, ['key'], 8 * HIDE_MS))
  assert.ok(!isBlocked(data, ['key'], 2 * HIDE_MS + BLOCK_MS[1]))
  assert.deepEqual(tidy(data, 60 * HIDE_MS).blocked, {}, 'and forgotten in the end')

  data = emptyTableList()
  assert.equal(report('a', 'AAAA', 0, ['a', 'key']), 'ok', 'nobody can report themselves')
  assert.equal(data.people.length, 0)
  const spree = Array.from({ length: 15 }, (_, i) => report('angry', 'AAAA', 0, [`p${i}`]))
  assert.equal(spree.filter((r) => r === 'ok').length, 10)
})

function directory() {
  const store = new Map<string, unknown>()
  const ctx = {
    storage: { get: async (k: string) => structuredClone(store.get(k)), put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)) },
    blockConcurrencyWhile: (work: () => Promise<unknown>) => work(),
  }
  const stub = new TableDirectory(ctx as never, {} as never)
  return { store, env: { Tables: { idFromName: () => 'all', get: () => stub } } as never }
}

async function sit(room: Room, id: string, address: string, seatKey = seatKeyFor(id)): Promise<FakeConnection> {
  const conn = connect(room)
  room.onConnect(conn, { request: knock('/', { [FROM_HEADER]: address }) })
  await send(room, conn, { type: 'JOIN', userId: id, name: id, avatar: '', seatKey })
  return conn
}

async function openTable(env: never, code: string, people: Record<string, string>, t: { after: (f: () => void) => void }) {
  const room: Room = makeRoom(env)
  room.name = `lobby-${code}`
  t.after(() => {
    clearTimeout(room.listTimer)
    room.clearClueScheduling()
  })
  const conns = new Map<string, FakeConnection>()
  for (const [id, address] of Object.entries(people)) conns.set(id, await sit(room, id, address))
  await send(room, conns.get(Object.keys(people)[0]!)!, { type: 'SET_PUBLIC_TABLE', on: true })
  return { room, conns }
}

const heard = (conn: FakeConnection, code: string) => conn.sent.some((m) => m.includes(`"${code}"`))

test('a reported player leaves at once and cannot come back to any public table', async (t) => {
  const { store, env } = directory()
  const logged: string[] = []
  t.mock.method(console, 'warn', (line: string) => logged.push(line))
  const one = await openTable(env, 'AAAA', { ann: '1.1.1.1', ben: '1.1.1.2', pest: '9.9.9.9' }, t)
  const say = (table: typeof one, from: string, targetId = 'pest', reason = 'chat') => send(table.room, table.conns.get(from)!, { type: 'REPORT_PLAYER', targetId, reason })
  await startWithWords(one.room, one.conns)
  await say(one, 'ann')
  await say(one, 'ann')
  await say(one, 'ben')
  for (const bad of [['ann', 'ann'], ['ann', '__proto__'], ['ann', 'nobody'], ['ann', 'pest', 'because']]) await say(one, ...(bad as [string, string]))
  assert.ok(one.room.state.players.pest, 'one table is not enough')

  const two = await openTable(env, 'BBBB', { cat: '1.1.1.3', dan: '1.1.1.4', pest: '9.9.9.9' }, t)
  await say(two, 'cat')
  assert.equal(two.room.state.players.pest, undefined)
  assert.ok(heard(two.conns.get('pest')!, 'BLOCKED'))
  assert.ok(logged.some((l) => l.includes('player_report') && l.includes('"name":"pest"')))
  assert.ok(!JSON.stringify([...store]).match(/9\.9\.9\.9|1\.1\.1|seat-key/), 'only scrambled ids are kept')
  for (const conn of two.conns.values()) for (const m of conn.sent) assert.ok(!m.includes('9.9.9.9'))

  assert.ok(heard(await sit(two.room, 'newname', '9.9.9.9', seatKeyFor('fresh')), 'BLOCKED'), 'same address, new browser')
  assert.ok(heard(await sit(two.room, 'pest', '8.8.8.8'), 'BLOCKED'), 'same browser, new address')
  assert.equal(two.room.state.players.newname, undefined)
  await sit(two.room, 'eve', '1.1.1.5')
  assert.ok(two.room.state.players.eve, 'everybody else is welcome')

  const own = await openTable(env, 'CCCC', { pest: '9.9.9.9', pal: '1.1.1.6' }, t)
  assert.ok(own.room.state.players.pest, 'a private table is still theirs')
  assert.equal(own.room.state.publicTable, null)
  assert.ok(heard(own.conns.get('pest')!, 'PUBLIC_BLOCKED'))
})

test('reports are for public tables, and somebody who left while we checked is not seated', async (t) => {
  const { store, env } = directory()
  const { room, conns } = await openTable(env, 'AAAA', { ann: '1.1.1.1', ben: '1.1.1.2' }, t)
  await send(room, conns.get('ann')!, { type: 'SET_PUBLIC_TABLE', on: false })
  await send(room, conns.get('ann')!, { type: 'REPORT_PLAYER', targetId: 'ben', reason: 'chat' })
  assert.deepEqual((store.get('tables:v1') as { people: unknown[] }).people, [])
  await send(room, conns.get('ann')!, { type: 'SET_PUBLIC_TABLE', on: true })
  const conn = connect(room)
  const joining = send(room, conn, { type: 'JOIN', userId: 'zed', name: 'zed', avatar: '', seatKey: seatKeyFor('zed') })
  disconnect(room, conn)
  await joining
  assert.equal(room.state.players.zed, undefined)
})

test('rude names become Guest where strangers can see them', async (t) => {
  const { env } = directory()
  const { room, conns } = await openTable(env, 'AAAA', { ann: '1.1.1.1', ben: '1.1.1.2' }, t)
  await send(room, conns.get('ann')!, { type: 'SET_PUBLIC_TABLE', on: false })
  await join(room, 'cat', 'Shit Head')
  assert.equal(room.state.players.cat.name, 'Shit Head', 'friends can call themselves what they like')
  await send(room, conns.get('ann')!, { type: 'SET_PUBLIC_TABLE', on: true })
  assert.equal(room.state.players.cat.name, SWAPPED_NAME)
  await join(room, 'dan', 'f u c k')
  assert.equal(room.state.players.dan.name, SWAPPED_NAME)
  assert.equal(room.state.players.ann.name, 'ann')
})
