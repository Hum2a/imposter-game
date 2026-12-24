import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import {
  connect,
  disconnect,
  join,
  joinAll,
  makeRoom,
  restartRoom,
  seatKeyFor,
  send,
  startWithWords,
  submitAllClues,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'

const ofType = (conn: FakeConnection, type: string) =>
  conn.sent.map((raw) => JSON.parse(raw)).filter((m) => m.type === type)
const errors = (conn: FakeConnection) => ofType(conn, 'ERROR').map((m) => m.code)

async function seatCode(room: Room, conn: FakeConnection): Promise<string> {
  await send(room, conn, { type: 'GET_SEAT_CODE' })
  return ofType(conn, 'SEAT_CODE').at(-1).code
}

async function claim(room: Room, userId: string, code: string, seatKey = seatKeyFor(userId)) {
  const conn = connect(room)
  await send(room, conn, { type: 'JOIN', userId, name: userId, avatar: '', seatKey, seatCode: code })
  return conn
}

test('ready is per player, wears off when idle and clears when the game starts', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  try {
    const room = makeRoom()
    const conns = await joinAll(room, ['a', 'b', 'c'])
    const ready = (id: string) => conns.get('a')!.lastState().players[id].ready === true
    await send(room, conns.get('b')!, { type: 'SET_READY', ready: true })
    assert.equal(ready('b'), true)
    assert.equal(ready('c'), false)

    mock.timers.tick(90_000)
    await send(room, conns.get('b')!, { type: 'ACTIVE' })
    mock.timers.tick(90_000)
    assert.equal(ready('b'), true, 'using the page keeps them ready')
    mock.timers.tick(31_000)
    assert.equal(ready('b'), false, 'two quiet minutes mean away')

    await send(room, conns.get('b')!, { type: 'SET_READY', ready: true })
    disconnect(room, conns.get('b')!)
    assert.equal(ready('b'), false, 'a dropped player is not ready')

    await send(room, conns.get('c')!, { type: 'SET_READY', ready: true })
    await startWithWords(room, conns)
    assert.equal(ready('c'), false)
    await send(room, conns.get('c')!, { type: 'SET_READY', ready: true })
    assert.equal(ready('c'), false, 'ready is for the lobby only')
  } finally {
    mock.timers.reset()
  }
})

test('only the host can use the host tools, and never on themself or a bot', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await send(room, conns.get('a')!, { type: 'ADD_BOT' })
  const before = JSON.stringify(room.state)
  const bot = Object.keys(room.state.players).find((id) => room.state.players[id].isBot)
  for (const type of ['TRANSFER_HOST', 'KICK_PLAYER', 'BAN_PLAYER', 'MUTE_PLAYER']) {
    await send(room, conns.get('b')!, { type, targetId: 'c' })
    await send(room, connect(room), { type, targetId: 'c' })
    for (const targetId of ['a', bot, 'nobody', '__proto__', 7]) {
      await send(room, conns.get('a')!, { type, targetId })
    }
  }
  assert.equal(JSON.stringify(room.state), before)
})

test('the host can hand over the room, and the table sees it', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b'])
  await send(room, conns.get('a')!, { type: 'TRANSFER_HOST', targetId: 'b' })
  const seen = conns.get('b')!.lastState()
  assert.equal(seen.hostId, 'b')
  assert.deepEqual(seen.modLog, [{ id: 1, kind: 'host', by: 'a', name: 'b' }])
  await send(room, conns.get('a')!, { type: 'KICK_PLAYER', targetId: 'b' })
  assert.ok(room.state.players.b, 'the old host has no powers left')
})

test('a removed player can come back, a banned one cannot', async () => {
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await send(room, conns.get('a')!, { type: 'KICK_PLAYER', targetId: 'b' })
  assert.deepEqual(errors(conns.get('b')!), ['KICKED'])
  assert.equal(room.state.players.b, undefined)
  await join(room, 'b')
  assert.ok(room.state.players.b)

  await send(room, conns.get('a')!, { type: 'BAN_PLAYER', targetId: 'c' })
  assert.deepEqual(errors(conns.get('c')!), ['BANNED'])
  assert.deepEqual(errors(await join(room, 'c')), ['BANNED'])
  const newId = await join(room, 'c2', 'c2', seatKeyFor('c'))
  assert.deepEqual(errors(newId), ['BANNED'], 'the same browser under a new id')

  const later = await restartRoom(storage)
  assert.deepEqual(errors(await join(later, 'c')), ['BANNED'], 'bans survive a restart')
  assert.ok(!JSON.stringify(conns.get('a')!.sent).includes('seat-key-for-c'))
})

test('removing a player mid-round frees everyone waiting on them', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c', 'd', 'e'])
  const { crewIds } = await startWithWords(room, conns)
  const target = crewIds.find((id) => id !== 'a')!
  for (const [id, conn] of conns) {
    if (id !== target) await send(room, conn, { type: 'SUBMIT_CLUE', text: 'round' })
  }
  assert.equal(room.state.phase, 'clue_write')
  await send(room, conns.get('a')!, { type: 'KICK_PLAYER', targetId: target })
  assert.equal(room.state.phase, 'clue_reveal')
})

test('hiding a player covers their clues, before and after', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  await submitAllClues(room, conns, (id) => `clue${id}`)
  assert.equal(conns.get('c')!.lastState().revealedClues.b, 'clueb')
  await send(room, conns.get('a')!, { type: 'MUTE_PLAYER', targetId: 'b' })
  assert.equal(conns.get('c')!.lastState().revealedClues.b, '')
  await send(room, conns.get('a')!, { type: 'CONTINUE_CLUE_REVEAL' })
  await submitAllClues(room, conns, (id) => `next${id}`)
  const seen = conns.get('c')!.lastState()
  assert.equal(seen.revealedClues.b, '')
  assert.equal(seen.revealedClues.a, 'nexta')
  assert.ok(!JSON.stringify(room.roundEvents).includes('clueb'), 'gone from the timeline too')
  await send(room, conns.get('a')!, { type: 'MUTE_PLAYER', targetId: 'b' })
  assert.equal(room.state.players.b.muted, false)
})

test('a seat code moves the word, clue, score and host role to a new device', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  room.state.scores.a = 4
  await send(room, conns.get('a')!, { type: 'SUBMIT_CLUE', text: 'round' })
  const old = conns.get('a')!
  const { word, imposterWord } = old.lastState()
  const { isImposter } = old.lastState().players.a
  const code = await seatCode(room, old)
  const oldCount = old.sent.length

  const phone = await claim(room, 'phone', code)
  const view = phone.lastState()
  assert.equal(view.viewerId, 'phone')
  assert.equal(view.word, word)
  assert.equal(view.imposterWord, imposterWord)
  assert.equal(view.players.phone.isImposter, isImposter)
  assert.equal(view.players.phone.name, 'a')
  assert.equal(view.myClue, 'round')
  assert.equal(view.scores.phone, 4)
  assert.equal(view.hostId, 'phone')
  assert.equal(room.state.players.a, undefined)

  assert.deepEqual(errors(old), ['SEAT_MOVED'])
  for (const raw of old.sent.slice(oldCount)) {
    const s = JSON.parse(raw)
    if (!s.phase) continue
    assert.equal(s.viewerId, null)
    assert.ok(!raw.includes('apple') && !raw.includes('orange'), 'the old device still sees a word')
  }
  await send(room, old, { type: 'END_GAME' })
  assert.equal(room.state.phase, 'clue_write', 'the old socket has no powers')
  await send(room, conns.get('b')!, { type: 'SUBMIT_CLUE', text: 'round' })
  await send(room, conns.get('c')!, { type: 'SUBMIT_CLUE', text: 'round' })
  assert.equal(room.state.phase, 'clue_reveal', 'the round carries on')
})

test('a seat code is private, works once and runs out', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  const code = await seatCode(room, conns.get('a')!)
  for (const id of ['b', 'c']) assert.ok(!conns.get(id)!.sent.join().includes(code))
  assert.ok(!JSON.stringify(room.state).includes(code))

  const newer = await seatCode(room, conns.get('a')!)
  const spectates = async (userId: string, used: string) => {
    const conn = await claim(room, userId, used)
    assert.equal(ofType(conn, 'SEAT_CODE_INVALID').length, 1)
    const view = conn.lastState()
    assert.equal(view.players[userId].isSpectator, true)
    assert.ok(!view.word && !view.imposterWord, 'a bad code shows no word')
  }
  await spectates('late1', code)
  await spectates('late2', 'BCDFGHJKLMNPQRST')
  await claim(room, 'phone', newer)
  await spectates('late3', newer)

  const last = await seatCode(room, conns.get('b')!)
  const now = Date.now()
  mock.timers.enable({ apis: ['Date'], now: now + 5 * 60_000 + 1 })
  try {
    await spectates('late4', last)
  } finally {
    mock.timers.reset()
  }
  assert.ok(room.state.players.b)
})

test('a seat code cannot be used to take someone else’s id or to see a second word', async () => {
  const room = makeRoom()
  const conns = await joinAll(room, ['a', 'b', 'c'])
  await startWithWords(room, conns)
  const code = await seatCode(room, conns.get('a')!)
  const thief = await claim(room, 'b', code, 'a-different-seat-key')
  assert.deepEqual(errors(thief), ['SEAT_TAKEN'])
  assert.ok(room.state.players.a)

  await claim(room, 'b', code)
  assert.ok(room.state.players.a && room.state.players.b, 'a player cannot swap seats mid-round')
})

test('an odd player id cannot rewrite the room when its seat moves', async () => {
  const room = makeRoom()
  await joinAll(room, ['a', 'b'])
  for (const id of ['phase', 'word', 'players', 'name']) {
    const conn = await join(room, id)
    await claim(room, `${id}-2`, await seatCode(room, conn))
    assert.equal(room.state.phase, 'lobby')
    assert.equal(room.state.players[`${id}-2`].name, id)
    assert.equal(room.state.players[id], undefined)
  }
})
