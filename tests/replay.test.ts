import assert from 'node:assert/strict'
import { test } from 'node:test'

import { frameAt, makeReplay, parseReplay, replayIdFromPath, SKIP } from '../src/lib/replay.ts'
import { joinAll, makeRoom, send, startWithWords, submitAllClues } from './helpers/room-harness.ts'

const { handleReplays, REPLAY_MS, SharedReplay } = await import('../server/src/replays.ts')

function shelf() {
  const kept = new Map<string, InstanceType<typeof SharedReplay>>()
  const alarms = new Map<string, number>()
  const env = {
    Replays: {
      idFromName: (id: string) => id,
      get: (id: string) => {
        if (!kept.has(id)) {
          const store = new Map<string, unknown>()
          const storage = {
            get: async (k: string) => structuredClone(store.get(k)),
            put: async (k: string, v: unknown) => void store.set(k, structuredClone(v)),
            deleteAll: async () => store.clear(),
            setAlarm: async (at: number) => void alarms.set(id, at),
            deleteAlarm: async () => void alarms.delete(id),
          }
          kept.set(id, new SharedReplay({ storage } as never, {} as never))
        }
        return kept.get(id)
      },
    },
  }
  const open = async (id: string, method = 'GET') => {
    const res = await handleReplays(new Request(`https://x.test/replays/${id}`, { method }), env as never)
    return res && { status: res.status, body: await res.json() }
  }
  return { env, open, alarms, kept }
}

async function finishedRound() {
  const things = shelf()
  const room = makeRoom(things.env)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await startWithWords(room, conns)
  await submitAllClues(room, conns)
  await send(room, conns.get('ada')!, { type: 'BUMP_SUSPICION', targetId: 'bob' })
  await send(room, conns.get('ada')!, { type: 'BUMP_SUSPICION', targetId: 'bob' })
  await send(room, conns.get('ada')!, { type: 'REDUCE_SUSPICION', targetId: 'bob' })
  await send(room, conns.get('ada')!, { type: 'CALL_VOTE' })
  while (room.state.phase === 'clue_reveal') await send(room, conns.get('ada')!, { type: 'CONTINUE_CLUE_REVEAL' })
  if (room.state.phase !== 'reveal') {
    room.finishRound?.('crew', 'caught_imposter')
  }
  room.clearVoteScheduling()
  assert.equal(room.state.phase, 'reveal')
  return { ...things, room, conns }
}

test('a replay steps through clues, marks, votes and the reveal', () => {
  const player = (id: string, over = {}) => ({ id, name: id.toUpperCase().at(-1)!, avatar: 's:20314', ...over })
  const replay = makeReplay(
    {
      round: 2,
      word: 'tea',
      imposterWord: 'coffee',
      players: { 'secret-a': player('secret-a'), 'secret-b': player('secret-b', { isImposter: true, avatar: 'd:1:photo' }), w: player('w', { isSpectator: true }) },
      gone: [{ id: 'left', name: 'Lefty' }],
    },
    [
      { seq: 9, kind: 'reveal', winner: 'crew' },
      { seq: 1, kind: 'phase', phase: 'clue_write', cycle: 1 },
      { seq: 2, kind: 'clue', playerId: 'secret-a', clue: 'warm' },
      { seq: 3, kind: 'clue', playerId: 'left', clue: 'mug' },
      { seq: 4, kind: 'suspect', playerId: 'secret-a', targetId: 'secret-b' },
      { seq: 5, kind: 'phase', phase: 'voting' },
      { seq: 6, kind: 'vote', playerId: 'secret-a', targetId: 'secret-b' },
      { seq: 7, kind: 'vote', playerId: 'secret-b', targetId: '__skip__' },
    ],
    '__skip__'
  )
  assert.doesNotMatch(JSON.stringify(replay), /secret-|photo|"W"/)
  assert.deepEqual(replay.players.map((p) => p.name), ['A', 'B', 'Lefty'])
  assert.deepEqual(frameAt(replay, 0), { clues: {}, marks: {}, pointing: {}, told: false })
  assert.deepEqual(frameAt(replay, 3), { clues: { 0: 'warm', 2: 'mug' }, marks: { 1: 1 }, pointing: { 0: 1 }, told: false })
  assert.deepEqual(frameAt(replay, 4).pointing, {}, 'the vote starts fresh')
  assert.deepEqual(frameAt(replay, 6).pointing, { 0: 1 })
  assert.equal(replay.events[6]!.target, SKIP)
  assert.equal(frameAt(replay, 6).told, false)
  assert.equal(frameAt(replay, 7).told, true)
  assert.deepEqual(parseReplay(JSON.parse(JSON.stringify(replay))), replay)
  for (const bad of [null, {}, { ...replay, events: [] }, { ...replay, players: [{}] }]) assert.equal(parseReplay(bad), null)
})

test('sharing is for people who played, the table can see it, and it can be taken down', async () => {
  const { room, conns, open } = await finishedRound()
  const shared = () => room.state.replayLink
  room.state.players.cat.isSpectator = true
  await send(room, conns.get('cat')!, { type: 'SHARE_REPLAY' })
  assert.equal(shared(), null)
  await send(room, conns.get('bob')!, { type: 'SHARE_REPLAY' })
  const { id, by } = shared()!
  assert.equal(by, 'bob')
  assert.equal(replayIdFromPath(`/replay/${id}`), id)
  assert.equal(conns.get('ada')!.lastState().replayLink.id, id)
  const found = await open(id)
  assert.equal(found!.status, 200)
  assert.ok(parseReplay(found!.body.replay))
  assert.ok(found!.body.replay.events.some((e: { kind: string }) => e.kind === 'suspect'))
  assert.equal((await open(id, 'POST'))!.status, 404)
  assert.equal((await open('0'.repeat(32)))!.status, 404)
  assert.equal((await open('__proto__'))!.status, 404)

  await send(room, conns.get('ada')!, { type: 'SHARE_REPLAY' })
  assert.equal(shared()!.id, id, 'one link per round')
  await send(room, conns.get('cat')!, { type: 'UNSHARE_REPLAY' })
  assert.ok(shared())
  await send(room, conns.get('ada')!, { type: 'UNSHARE_REPLAY' })
  assert.equal(shared(), null)
  assert.equal((await open(id))!.status, 404)
})

test('a shared replay runs out after a week and deletes itself', async (t) => {
  const { room, conns, open, alarms, kept } = await finishedRound()
  await send(room, conns.get('ada')!, { type: 'SHARE_REPLAY' })
  const { id, expiresAt } = room.state.replayLink!
  assert.equal(alarms.get(id), expiresAt)
  assert.ok(Math.abs(expiresAt - Date.now() - REPLAY_MS) < 5_000)
  await send(room, conns.get('ada')!, { type: 'NEXT_ROUND' })
  assert.equal(room.state.replayLink, null, 'the next round starts private')
  room.clearClueScheduling()
  assert.equal((await open(id))!.status, 200)
  t.mock.timers.enable({ apis: ['Date'], now: expiresAt })
  assert.equal((await open(id))!.status, 404)
  t.mock.timers.reset()
  await kept.get(id)!.alarm()
  assert.equal((await open(id))!.status, 404)
})

test('marks cannot fill the timeline, and nothing is shared mid-round', async () => {
  const room = makeRoom(shelf().env)
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  await startWithWords(room, conns)
  await send(room, conns.get('ada')!, { type: 'SHARE_REPLAY' })
  assert.equal(room.state.replayLink, null)
  await submitAllClues(room, conns)
  for (let i = 0; i < 100; i++) await send(room, conns.get('ada')!, { type: 'BUMP_SUSPICION', targetId: 'bob' })
  assert.equal(room.roundEvents.filter((e: { kind: string }) => e.kind === 'suspect').length, 60)
  assert.equal(room.state.suspicion.bob, 100)
})
