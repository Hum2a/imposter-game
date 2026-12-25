import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MAX_RING_SEATS, RING_WIDTH, pointerPath, ringHeight, seatPosition, seatsInRing } from '../src/lib/table-seats.ts'
import { connect, makeRoom, send } from './helpers/room-harness.ts'

test('no two seats overlap and every seat fits, at every size of table', () => {
  for (let n = 2; n <= MAX_RING_SEATS; n++) {
    const seats = Array.from({ length: n }, (_, i) => seatPosition(i, n))
    for (const [i, a] of seats.entries()) {
      assert.ok(a.x >= 88 && a.x <= RING_WIDTH - 88 && a.y >= 108 && a.y <= ringHeight(n) - 108, `${n}: seat ${i} inside`)
      for (const b of seats.slice(i + 1)) {
        assert.ok(Math.abs(a.x - b.x) >= 176 || Math.abs(a.y - b.y) >= 216, `${n}: seats apart`)
      }
      for (const b of seats) if (a !== b) assert.match(pointerPath(a, b, ringHeight(n)), /^M.+L/)
    }
    assert.ok(seats[0]!.y > ringHeight(n) / 2, 'the viewer sits at the near side')
  }
  assert.equal(seatsInRing(1), false)
  assert.equal(seatsInRing(MAX_RING_SEATS + 1), false)
})

test('the table sees who each player last pointed at, until it is taken back', async () => {
  const room = makeRoom()
  const conns = new Map<string, ReturnType<typeof connect>>()
  for (const id of ['ada', 'bob', 'cat', 'dan']) {
    const conn = connect(room)
    conns.set(id, conn)
    await send(room, conn, { type: 'JOIN', userId: id, name: id, avatar: '', seatKey: `key-${id}-0123456789abcdef` })
  }
  const say = (id: string, type: string, targetId: string) => send(room, conns.get(id)!, { type, targetId })
  const pointing = () => conns.get('dan')!.lastState().pointing
  await say('ada', 'BUMP_SUSPICION', 'bob')
  assert.deepEqual(pointing(), {}, 'only while clues are out')

  room.state.phase = 'clue_reveal'
  await say('ada', 'BUMP_SUSPICION', 'bob')
  await say('cat', 'BUMP_SUSPICION', 'bob')
  await say('bob', 'BUMP_SUSPICION', 'ada')
  assert.deepEqual(pointing(), { ada: 'bob', cat: 'bob', bob: 'ada' })
  await say('ada', 'BUMP_SUSPICION', 'cat')
  assert.equal(pointing().ada, 'cat', 'the last one counts')
  await say('ada', 'BUMP_SUSPICION', 'ada')
  assert.equal(pointing().ada, 'cat', 'nobody points at themselves')

  await say('dan', 'REDUCE_SUSPICION', 'cat')
  assert.equal(pointing().ada, undefined, 'no marks left, so no arrow')
  await say('cat', 'REDUCE_SUSPICION', 'bob')
  assert.deepEqual(pointing(), { bob: 'ada' })
})
