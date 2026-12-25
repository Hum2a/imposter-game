import assert from 'node:assert/strict'
import { test } from 'node:test'

import { newSteps, newTableCount, type TableCount } from '../server/src/table-count.ts'
import { disconnect, join, joinAll, makeRoom, restartRoom, send, startWithWords, submitAllClues, type Room } from './helpers/room-harness.ts'

const at = (count: TableCount, phase: string, winner: string | null = null, players = 5) =>
  newSteps(count, { phase, winner, players, packId: 'food' })

test('each step counts once, in order, with none missing before it', () => {
  const count = newTableCount()
  assert.deepEqual(at(count, 'lobby', null, 2), [])
  assert.deepEqual(at(count, 'lobby', null, 3), ['seated'])
  assert.deepEqual(at(count, 'clue_write'), ['start'])
  assert.deepEqual(at(count, 'clue_write'), [])
  assert.deepEqual([count.size, count.pack], ['5-6', 'food'])
  assert.deepEqual(at(count, 'reveal'), [], 'a round nobody won is not finished')
  assert.deepEqual(at(count, 'clue_write', null, 9), [], 'and starting again is not a rematch')
  assert.deepEqual(at(count, 'voting'), ['clues', 'vote'], 'an early vote skips no step')
  assert.deepEqual(at(count, 'reveal', 'crew'), ['finish'])
  assert.deepEqual(at(count, 'lobby', null, 3), [])
  assert.deepEqual(at(count, 'clue_write', null, 9), ['rematch'])
  assert.equal(count.size, '5-6', 'the first round decides the size')
})

const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'public' }

test('the server sends totals with nothing about anybody, and none without a database or with bots', async (t) => {
  const sent: { url: string; body: Record<string, string> }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.endsWith('/flags_off')) return Response.json([])
    sent.push({ url, body: JSON.parse(init.body as string) })
    throw new Error('offline')
  })
  const play = async (env: Record<string, string>, name: string) => {
    const storage = new Map<string, string>()
    const room: Room = makeRoom(env, storage)
    room.name = name
    const conns = await joinAll(room, ['ada', 'bob', 'cat'])
    await startWithWords(room, conns)
    await submitAllClues(room, conns)
    t.after(() => {
      room.clearClueScheduling()
      room.clearVoteScheduling()
    })
    return { room, conns, storage }
  }
  await play({}, 'lobby-AAAA')
  assert.equal(sent.length, 0)

  const { room, conns, storage } = await play(ENV, 'lobby-SECRET')
  assert.deepEqual(sent.map((s) => s.body.p_step), ['seated', 'start', 'clues'])
  assert.deepEqual(sent[1]!.body, { p_step: 'start', p_place: 'web', p_size: '3-4', p_pack: 'own' })
  assert.ok(sent.every((s) => s.url === 'https://db.test/rest/v1/rpc/count_table_step'))
  assert.ok(!JSON.stringify(sent).match(/SECRET|ada|apple|orange/))
  assert.deepEqual(JSON.parse(storage.get([...storage.keys()].find((k) => storage.get(k)!.includes('tableCount'))!)!).tableCount.done, ['seated', 'start', 'clues'], 'kept through a restart')
  const again = await restartRoom(storage)
  assert.deepEqual(again.tableCount, room.tableCount)
  for (const timer of again.disconnectGrace.values()) clearTimeout(timer)
  again.clearClueScheduling()
  again.clearVoteScheduling()

  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const conn of conns.values()) disconnect(room, conn)
  t.mock.timers.tick(60_000)
  assert.deepEqual(room.tableCount, newTableCount(), 'an empty table starts over')
  t.mock.timers.reset()

  sent.length = 0
  const solo: Room = makeRoom(ENV)
  const host = await join(solo, 'ada')
  await send(solo, host, { type: 'ADD_BOT' })
  await send(solo, host, { type: 'ADD_BOT' })
  assert.ok(Object.keys(solo.state.players).length >= 2)
  assert.equal(sent.length, 0, 'practice does not count')
})
