import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, joinAll, makeRoom, makeStillRoom, startWithWords, submitAllClues, type FakeConnection, type Room } from './helpers/room-harness.ts'
import { MESSAGES } from '../server/src/messages.ts'

/** FUZZ_SEED=<seed> repeats a failure. */
const ONLY = process.env.FUZZ_SEED
const SEEDS = ONLY ? [Number(ONLY)] : Array.from({ length: 150 }, (_, i) => i + 1)
const PER_SEED = 200

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const NASTY: unknown[] = [
  null, true, false, 0, -1, 1e308, 0.5, '', ' ', 'bob', 'cat', 'crispy', '__proto__', 'constructor', 'toString', ' constructor ',
  'hasOwnProperty', '\u0000', '\u202Eabc', '😀'.repeat(50), 'x'.repeat(5000), [], ['bob'], {}, { length: 5 }, { toString: 1 }, [[[[]]]],
]
const FIELDS = ['userId', 'name', 'avatar', 'seatKey', 'seatCode', 'partyJwt', 'accessToken', 'protocol', 'targetId', 'text', 'on', 'ready', 'skip', 'wager', 'phrase', 'reaction', 'rating', 'reason', 'language', 'word', 'imposterWord', 'category', 'packId', 'writeSeconds', 'maxClueRounds', 'voteSeconds', 'matchTarget', 'seriesRounds', 'wordLevel', 'discussionSeconds', 'finalGuess', 'twists']
const RAW = ['', '{', 'null', '[]', '"JOIN"', '7', '{"type":7}', '{"type":"__proto__"}', '{"type":"constructor"}', '{"type":"JOIN","__proto__":{"userId":"x","name":"x"}}', '['.repeat(3000), '{"type":"' + 'A'.repeat(20_000) + '"}']

/** Nothing the room keeps may be out of shape afterwards. */
function sound(room: Room, where: string) {
  const s = room.state
  JSON.stringify(s, (key, value) => {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `${where}: ${key} is a number`)
    return value
  })
  for (const map of [s.suspicion, s.votes, s.pointing, s.scores]) {
    assert.equal(Object.getPrototypeOf(map), Object.prototype, where)
    for (const id of Object.keys(map)) assert.ok(!(id in Object.prototype), `${where}: ${id}`)
  }
  for (const n of Object.values(s.suspicion)) assert.equal(typeof n, 'number', where)
  for (const [id, p] of Object.entries(s.players) as [string, { id: string; name: unknown; avatar: unknown }][]) {
    assert.equal(p.id, id, where)
    assert.ok(typeof p.name === 'string' && typeof p.avatar === 'string', where)
  }
  assert.deepEqual(Object.keys(Object.prototype), [], `${where}: nothing leaked into every object`)
}

test(`${SEEDS.length * PER_SEED} broken and hostile messages never break a room`, async () => {
  const { warn, log } = console
  Object.assign(console, { warn: () => {}, log: () => {} })
  try {
    for (const seed of SEEDS) {
      const random = rng(seed)
      const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
      const room = makeStillRoom()
      // A crash here would be caught and reported; the test wants to see it.
      room.isFlooding = () => false
      const conns = await joinAll(room, ['ada', 'bob', 'cat', 'dan'])
      if (seed % 3) await startWithWords(room, conns)
      if (seed % 3 === 2) await submitAllClues(room, conns)
      const people: FakeConnection[] = [...conns.values(), connect(room)]
      for (let i = 0; i < PER_SEED; i++) {
        const message: Record<string, unknown> = { type: pick(Object.keys(MESSAGES)) }
        for (let n = Math.floor(random() * 6); n > 0; n--) message[pick(FIELDS)] = pick(NASTY)
        const raw = random() < 0.1 ? pick(RAW) : JSON.stringify(message)
        const where = `seed ${seed}, message ${i}: ${raw.slice(0, 200)}`
        try {
          await room.handleMessage(pick(people), random() < 0.1 ? new TextEncoder().encode(raw) : raw)
        } catch (error) {
          assert.fail(`${where}\n${(error as Error).stack}`)
        }
        sound(room, where)
      }
      room.endGame()
    }
  } finally {
    Object.assign(console, { warn, log })
  }
})

test('nonsense closes the connection after twenty, a flood after six hundred, and the table plays on', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['ada', 'bob', 'cat'])
  const { warn } = console
  console.warn = () => {}
  try {
    const bad = connect(room)
    for (let i = 0; i < 19; i++) await room.onMessage(bad, '{nope')
    assert.ok(room._conns.includes(bad))
    await room.onMessage(bad, 'x'.repeat(20_000))
    assert.ok(!room._conns.includes(bad))

    const loud = connect(room)
    for (let i = 0; i < 600; i++) await room.onMessage(loud, '{"type":"ACTIVE"}')
    assert.ok(!room._conns.includes(loud))
  } finally {
    console.warn = warn
  }
  await startWithWords(room, conns)
  assert.equal(room.state.phase, 'clue_write')
  room.endGame()
  for (const conn of [...room._conns]) conn.close()
  for (const timer of room.disconnectGrace.values()) clearTimeout(timer)
})
