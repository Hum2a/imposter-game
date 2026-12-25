import assert from 'node:assert/strict'
import { test } from 'node:test'
import { constants, deflateRawSync } from 'node:zlib'

import { joinAll, makeRoom, send, startWithWords, submitAllClues, type FakeConnection, type Room } from './helpers/room-harness.ts'

/**
 * What one phone receives in each phase, in bytes, for a table of 12. Raising a number is fine with a reason in the
 * pull request. The table and why there are no partial updates: docs/SPEED.md.
 */
const LARGEST = { lobby: 4_000, clue_write: 4_500, clue_reveal: 4_500, voting: 4_500, reveal: 8_000 }
const ON_THE_WIRE = 650

type Sizes = Record<string, { messages: number; raw: number; largest: number; wire: number; changed: number }>

/** Browser and server agree to compress, and each message may refer back to the 32 KB before it. */
function measure(conn: FakeConnection): Sizes {
  const sizes: Sizes = {}
  let history = Buffer.alloc(0)
  let before: Record<string, unknown> = {}
  for (const line of conn.sent) {
    const state = JSON.parse(line) as Record<string, unknown>
    if (typeof state.phase !== 'string') continue
    const wire = deflateRawSync(line, { finishFlush: constants.Z_SYNC_FLUSH, dictionary: history.length ? history : undefined }).length
    history = Buffer.concat([history, Buffer.from(line)]).subarray(-32_768)
    const changed = JSON.stringify(Object.fromEntries(Object.entries(state).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])))).length
    before = state
    const s = (sizes[state.phase] ??= { messages: 0, raw: 0, largest: 0, wire: 0, changed: 0 })
    s.messages += 1
    s.raw += line.length
    s.largest = Math.max(s.largest, line.length)
    s.wire += wire
    s.changed += changed
  }
  return sizes
}

async function playOne(people: number): Promise<{ room: Room; sizes: Sizes }> {
  const room = makeRoom()
  const names = Array.from({ length: people }, (_, i) => `player-${i}`)
  const conns = await joinAll(room, names)
  await send(room, conns.get(names[0]!)!, { type: 'SET_GAME_SETTINGS', maxClueRounds: 2 })
  const { imposterId } = await startWithWords(room, conns)
  await submitAllClues(room, conns, (id) => `orchard${String.fromCharCode(97 + Number(id.slice(7)))}`)
  await send(room, conns.get(names[1]!)!, { type: 'CALL_VOTE' })
  for (const [id, conn] of conns) await send(room, conn, { type: 'CAST_VOTE', targetId: id === imposterId ? names.find((n) => n !== id) : imposterId })
  assert.equal(room.state.phase, 'reveal')
  return { room, sizes: measure(conns.get(names[1]!)!) }
}

test('no phase sends a phone more than it should', async () => {
  for (const people of [6, 12]) {
    const { sizes } = await playOne(people)
    for (const [phase, s] of Object.entries(sizes)) {
      if (process.env.SHOW) console.log(people, phase, `${s.messages} messages, ${Math.round(s.raw / s.messages)} bytes each, largest ${s.largest}, compressed ${Math.round(s.wire / s.messages)}, changed parts only ${Math.round(s.changed / s.messages)}`)
      assert.ok(s.largest <= LARGEST[phase as keyof typeof LARGEST], `${phase} with ${people}: ${s.largest} bytes`)
      assert.ok(s.wire / s.messages <= ON_THE_WIRE, `${phase} with ${people}: ${s.wire / s.messages} bytes compressed`)
    }
  }
})
