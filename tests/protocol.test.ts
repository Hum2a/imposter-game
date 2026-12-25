import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { OLDEST_CLIENT, PROTOCOL as SERVER } from '../server/src/protocol.ts'
import { PROTOCOL as PAGE } from '../src/lib/protocol.ts'
import { connect, makeRoom, send } from './helpers/room-harness.ts'

const seat = { type: 'JOIN', name: 'Ada', avatar: '', seatKey: 'k'.repeat(24) }
const errors = (conn: { sent: string[] }) => conn.sent.map((raw) => JSON.parse(raw)).filter((m) => m.type === 'ERROR').map((m) => m.code)

test('the page and the server agree on the protocol, and the page is new enough', () => {
  assert.equal(PAGE, SERVER)
  assert.ok(OLDEST_CLIENT <= PAGE)
})

test('a page from before protocols existed still gets a seat, and is told what the server speaks', async () => {
  const room = makeRoom()
  const conn = connect(room)
  await send(room, conn, { ...seat, userId: 'ada' })
  assert.equal(conn.lastState().players.ada.name, 'Ada')
  assert.equal(conn.lastState().protocol, SERVER)
})

test('a page that is too old is told so and gets no seat', async () => {
  const room = makeRoom()
  room.oldestClient = 2
  for (const protocol of [undefined, 1, '2', NaN, -3, 1.5]) {
    const conn = connect(room)
    await send(room, conn, { ...seat, userId: 'ada', protocol })
    assert.deepEqual(errors(conn), ['OLD_CLIENT'], String(protocol))
  }
  assert.deepEqual(Object.keys(room.state.players), [])
  const conn = connect(room)
  await send(room, conn, { ...seat, userId: 'ada', protocol: 2 })
  assert.deepEqual(errors(conn), [])
})

test('both packages carry the same version', () => {
  const version = (file: string) => (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version
  assert.equal(version('package.json'), version('server/package.json'))
})
