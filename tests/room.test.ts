import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  connect,
  join,
  joinAll,
  makeRoom,
  send,
  startWithWords,
  submitAllClues,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'

/** Fake timers so clue/vote deadlines and the 45s grace never stall the suite. */
function fakeTimers(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  return {
    tick(ms: number) {
      t.mock.timers.tick(ms)
    },
  }
}

async function startedRoom(t: TestContext, ids = ['ada', 'grace', 'linus']) {
  const timers = fakeTimers(t)
  const room = makeRoom()
  const conns = await joinAll(room, ids)
  const { imposterId, crewIds } = await startWithWords(room, conns)
  return { timers, room, conns, imposterId, crewIds }
}

test('lobby: first joiner is host, later joiners are not', async (t) => {
  fakeTimers(t)
  const room = makeRoom()
  const conns = await joinAll(room, ['ada', 'grace'])
  assert.equal(room.state.phase, 'lobby')
  assert.equal(room.state.hostId, 'ada')
  assert.deepEqual(Object.keys(room.state.players).sort(), ['ada', 'grace'])
  assert.equal(conns.get('grace')!.lastState().hostId, 'ada')
})

test('full round: lobby > clue_write > clue_reveal > voting > reveal, crew wins', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t)
  assert.equal(room.state.phase, 'clue_write')

  await submitAllClues(room, conns, (id) => (id === imposterId ? 'citrus' : 'orchard'))
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues[imposterId], 'citrus')

  const host = conns.get(room.state.hostId)!
  await send(room, host, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')

  for (const crewId of crewIds) {
    await send(room, conns.get(crewId)!, { type: 'CAST_VOTE', targetId: imposterId })
  }
  await send(room, conns.get(imposterId)!, { type: 'CAST_VOTE', targetId: crewIds[0] })

  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.winner, 'crew')
  assert.equal(room.state.revealReason, 'caught_imposter')
  assert.equal(room.state.stats.crewWins, 1)
  assert.equal(room.state.stats.roundsCompleted, 1)
  // Reveal is the first moment both words are public.
  const reveal = conns.get(crewIds[0]!)!.lastState()
  assert.equal(reveal.word, 'apple')
  assert.equal(reveal.imposterWord, 'orange')
  assert.equal(reveal.players[imposterId].isImposter, true)
})

test('wrong accusation lets the imposter win', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t)
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  const scapegoat = crewIds[0]!
  for (const [id, conn] of conns) {
    const target = id === scapegoat ? imposterId : scapegoat
    await send(room, conn, { type: 'CAST_VOTE', targetId: target })
  }
  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.winner, 'imposter')
  assert.equal(room.state.revealReason, 'wrong_accusation')
  assert.equal(room.state.stats.imposterWins, 1)
})

test('no pre-reveal state leaks the other word or any imposter flag', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t)
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')

  for (const crewId of crewIds) {
    for (const raw of conns.get(crewId)!.sent) {
      const state = JSON.parse(raw)
      // Lobby exception by design: the host (who set the custom pair) sees a
      // nextRoundWords preview. Nobody else may, and it ends at game start.
      if (state.phase === 'lobby') {
        if (crewId !== room.state.hostId) assert.equal(state.nextRoundWords, undefined)
        continue
      }
      assert.ok(!raw.includes('orange'), `crew ${crewId} received the imposter word: ${raw}`)
      if (state.phase && state.phase !== 'reveal') {
        assert.equal(state.imposterWord, '')
        for (const p of Object.values(state.players) as { isImposter: boolean }[]) {
          assert.equal(p.isImposter, false, 'crew socket saw an imposter flag pre-reveal')
        }
      }
    }
  }
  for (const raw of conns.get(imposterId)!.sent) {
    const state = JSON.parse(raw)
    if (state.phase === 'lobby') {
      if (imposterId !== room.state.hostId) assert.equal(state.nextRoundWords, undefined)
      continue
    }
    assert.ok(!raw.includes('apple'), `imposter received the crew word: ${raw}`)
    if (state.phase && state.phase !== 'reveal' && state.phase !== 'lobby') {
      assert.equal(state.word, '')
      assert.equal(state.imposterWord, 'orange')
      // Only the imposter's own flag may be true on their socket.
      for (const p of Object.values(state.players) as { id: string; isImposter: boolean }[]) {
        assert.equal(p.isImposter, p.id === imposterId)
      }
    }
  }
})

test('clue timer expiry reveals submitted clues and blanks for missing ones', async (t) => {
  const { timers, room, conns, crewIds } = await startedRoom(t)
  await send(room, conns.get(crewIds[0]!)!, { type: 'SUBMIT_CLUE', text: 'orchard' })
  assert.equal(room.state.phase, 'clue_write')
  timers.tick(room.state.gameSettings.writeSeconds * 1000)
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues[crewIds[0]!], 'orchard')
  assert.equal(room.state.revealedClues[crewIds[1]!], '')
})

test('private clues stay private during clue_write (only submitted flags + own clue)', async (t) => {
  const { room, conns, crewIds } = await startedRoom(t)
  await send(room, conns.get(crewIds[0]!)!, { type: 'SUBMIT_CLUE', text: 'orchard' })
  const other = conns.get(crewIds[1]!)!.lastState()
  assert.equal(other.cluesSubmitted[crewIds[0]!], true)
  assert.deepEqual(other.revealedClues, {})
  assert.equal(other.myClue, null)
  assert.ok(!JSON.stringify(other).includes('orchard'))
  assert.equal(conns.get(crewIds[0]!)!.lastState().myClue, 'orchard')
})

test('vote tie is broken deterministically and still reveals', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t, [
    'ada',
    'grace',
    'linus',
    'margaret',
  ])
  t.mock.method(Math, 'random', () => 0)
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  // 2 votes for the imposter, 2 for a crew member: a tie.
  const [a, b, c] = crewIds as [string, string, string]
  await send(room, conns.get(a)!, { type: 'CAST_VOTE', targetId: imposterId })
  await send(room, conns.get(b)!, { type: 'CAST_VOTE', targetId: imposterId })
  await send(room, conns.get(c)!, { type: 'CAST_VOTE', targetId: a })
  await send(room, conns.get(imposterId)!, { type: 'CAST_VOTE', targetId: a })
  assert.equal(room.state.phase, 'reveal')
  // random()=0 picks the first tied id in sorted order.
  const accused = [imposterId, a].sort()[0]!
  assert.equal(room.state.winner, accused === imposterId ? 'crew' : 'imposter')
})

test('voting timeout auto-skips non-voters; all-skip returns to clues', async (t) => {
  const { timers, room, conns } = await startedRoom(t)
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')
  timers.tick(room.state.gameSettings.voteSeconds * 1000)
  // Everyone auto-skipped: strict-majority skip, same words, back to clue_write.
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.word, 'apple')
  assert.equal(room.state.imposterWord, 'orange')
  assert.equal(room.state.winner, null)
})

test('strict-majority skip vote returns to clue_write without revealing', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t)
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  for (const crewId of crewIds) {
    await send(room, conns.get(crewId)!, { type: 'CAST_VOTE', skip: true })
  }
  await send(room, conns.get(imposterId)!, { type: 'CAST_VOTE', targetId: crewIds[0] })
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.winner, null)
})

test('spectator joining mid-round gets no secrets and cannot clue or vote', async (t) => {
  const { room, conns } = await startedRoom(t)
  const spectator = await join(room, 'watcher')
  assert.equal(room.state.players.watcher.isSpectator, true)
  const seen = spectator.lastState()
  assert.equal(seen.word, '')
  assert.equal(seen.imposterWord, '')
  for (const raw of spectator.sent) {
    assert.ok(!raw.includes('apple') && !raw.includes('orange'))
  }
  await send(room, spectator, { type: 'SUBMIT_CLUE', text: 'sneaky' })
  await submitAllClues(room, conns)
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues.watcher, undefined)

  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  await send(room, spectator, { type: 'CAST_VOTE', targetId: 'ada' })
  assert.equal(room.state.votes.watcher, undefined)
})

test('reconnect inside the 45s grace keeps the player and host role', async (t) => {
  const { timers, room, conns } = await startedRoom(t)
  const hostId = room.state.hostId as string
  const hostConn = conns.get(hostId)!
  room._conns = room._conns.filter((c: FakeConnection) => c !== hostConn)
  room.onClose(hostConn)
  timers.tick(44_000)
  assert.ok(room.state.players[hostId], 'player kept during grace')
  const rejoined = await join(room, hostId)
  timers.tick(60_000)
  assert.ok(room.state.players[hostId], 'grace timer was cancelled by reconnect')
  assert.equal(room.state.hostId, hostId)
  assert.equal(rejoined.lastState().players[hostId].isSpectator, false)
})

test('disconnect past the grace removes the player and hands off host', async (t) => {
  const { timers, room, conns } = await startedRoom(t)
  const hostId = room.state.hostId as string
  const hostConn = conns.get(hostId)!
  room._conns = room._conns.filter((c: FakeConnection) => c !== hostConn)
  room.onClose(hostConn)
  timers.tick(45_000)
  assert.equal(room.state.players[hostId], undefined)
  assert.notEqual(room.state.hostId, hostId)
  assert.ok(room.state.players[room.state.hostId])
  assert.equal(room.state.players[room.state.hostId].isSpectator, false)
})

test('rejoining after the grace mid-round comes back as a spectator', async (t) => {
  const { timers, room, conns, crewIds } = await startedRoom(t)
  const goneId = crewIds[0]!
  const goneConn = conns.get(goneId)!
  room._conns = room._conns.filter((c: FakeConnection) => c !== goneConn)
  room.onClose(goneConn)
  timers.tick(45_000)
  assert.equal(room.state.players[goneId], undefined)
  await join(room, goneId)
  assert.equal(room.state.players[goneId].isSpectator, true)
})

test('rotateHostEachRound moves host to the next sorted id on next round', async (t) => {
  fakeTimers(t)
  const room: Room = makeRoom()
  const conns = await joinAll(room, ['ada', 'grace', 'linus'])
  await send(room, conns.get('ada')!, {
    type: 'SET_GAME_SETTINGS',
    rotateHostEachRound: true,
  })
  const { imposterId, crewIds } = await startWithWords(room, conns)
  await submitAllClues(room, conns)
  await send(room, conns.get('ada')!, { type: 'CALL_VOTE' })
  for (const crewId of crewIds) {
    await send(room, conns.get(crewId)!, { type: 'CAST_VOTE', targetId: imposterId })
  }
  await send(room, conns.get(imposterId)!, { type: 'CAST_VOTE', targetId: crewIds[0] })
  assert.equal(room.state.phase, 'reveal')
  await send(room, conns.get('ada')!, { type: 'NEXT_ROUND' })
  assert.equal(room.state.hostId, 'grace')
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.round, 2)
})

test('only the host can start, set words or change settings', async (t) => {
  fakeTimers(t)
  const room = makeRoom()
  const conns = await joinAll(room, ['ada', 'grace'])
  await send(room, conns.get('grace')!, { type: 'SET_NEXT_WORDS', word: 'x', imposterWord: 'y' })
  assert.equal(room.state.hasCustomNextRound, false)
  await send(room, conns.get('grace')!, { type: 'SET_GAME_SETTINGS', writeSeconds: 99 })
  assert.notEqual(room.state.gameSettings.writeSeconds, 99)
  await send(room, conns.get('grace')!, { type: 'START_GAME' })
  assert.equal(room.state.phase, 'lobby')
})

test('continue from clue_reveal cycles clues, then forces voting on the last cycle', async (t) => {
  fakeTimers(t)
  const room = makeRoom()
  const conns = await joinAll(room, ['ada', 'grace', 'linus'])
  await send(room, conns.get('ada')!, { type: 'SET_GAME_SETTINGS', maxClueRounds: 2 })
  await startWithWords(room, conns)
  await submitAllClues(room, conns)
  assert.equal(room.state.phase, 'clue_reveal')
  await send(room, conns.get('ada')!, { type: 'CONTINUE_CLUE_REVEAL' })
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.clueCycle, 2)
  await submitAllClues(room, conns)
  await send(room, conns.get('ada')!, { type: 'CONTINUE_CLUE_REVEAL' })
  assert.equal(room.state.phase, 'voting')
})

test('back to lobby clears secrets and spectating', async (t) => {
  const { room, conns } = await startedRoom(t)
  await join(room, 'watcher')
  await send(room, conns.get(room.state.hostId)!, { type: 'BACK_TO_LOBBY' })
  assert.equal(room.state.phase, 'lobby')
  assert.equal(room.state.word, '')
  assert.equal(room.state.imposterWord, '')
  for (const p of Object.values(room.state.players) as { isImposter: boolean; isSpectator: boolean }[]) {
    assert.equal(p.isImposter, false)
    assert.equal(p.isSpectator, false)
  }
})

test('a fresh connection with no join gets no secrets', async (t) => {
  const { room } = await startedRoom(t)
  const anon = connect(room)
  const seen = anon.lastState()
  assert.equal(seen.word, '')
  assert.equal(seen.imposterWord, '')
  for (const raw of anon.sent) {
    assert.ok(!raw.includes('apple') && !raw.includes('orange'))
  }
})

test('round timeline is absent pre-reveal and ordered at reveal', async (t) => {
  const { room, conns, imposterId, crewIds } = await startedRoom(t)
  await submitAllClues(room, conns, (id) => (id === imposterId ? 'citrus' : 'orchard'))
  const hostId = room.state.hostId as string
  await send(room, conns.get(hostId)!, { type: 'CALL_VOTE' })
  for (const crewId of crewIds) {
    await send(room, conns.get(crewId)!, { type: 'CAST_VOTE', targetId: imposterId })
  }
  await send(room, conns.get(imposterId)!, { type: 'CAST_VOTE', targetId: crewIds[0] })
  assert.equal(room.state.phase, 'reveal')

  for (const conn of conns.values()) {
    for (const raw of conn.sent) {
      const state = JSON.parse(raw)
      if (state.phase && state.phase !== 'reveal') {
        assert.equal(state.roundTimeline, undefined, `timeline leaked in ${state.phase}`)
        assert.ok(!raw.includes('roundTimeline'))
      }
    }
  }

  const timeline = conns.get(crewIds[0]!)!.lastState().roundTimeline as {
    seq: number
    kind: string
    phase?: string
    playerId?: string
    clue?: string
    cycle?: number
  }[]
  assert.ok(Array.isArray(timeline) && timeline.length > 0)
  assert.deepEqual(
    timeline.map((e) => e.seq),
    timeline.map((_, i) => i + 1),
    'seq is a dense 1-based order'
  )
  const kinds = timeline.map((e) => (e.kind === 'phase' ? `phase:${e.phase}` : e.kind))
  assert.equal(kinds[0], 'phase:clue_write')
  assert.ok(kinds.includes('phase:clue_reveal'))
  assert.ok(kinds.includes('call_vote'))
  assert.ok(kinds.indexOf('call_vote') < kinds.indexOf('phase:voting'))
  assert.equal(kinds.at(-1), 'reveal')
  const clues = timeline.filter((e) => e.kind === 'clue')
  assert.equal(clues.length, 3)
  assert.equal(clues.find((e) => e.playerId === imposterId)?.clue, 'citrus')
  assert.equal(timeline.filter((e) => e.kind === 'vote').length, 3)
})

test('timeline records clue/vote timeouts and skip returns', async (t) => {
  const { timers, room, conns } = await startedRoom(t)
  timers.tick(room.state.gameSettings.writeSeconds * 1000) // clue timeout
  assert.equal(room.state.phase, 'clue_reveal')
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  timers.tick(room.state.gameSettings.voteSeconds * 1000) // vote timeout, all auto-skip
  assert.equal(room.state.phase, 'clue_write')
  // Finish the round to reach reveal and read the timeline.
  await submitAllClues(room, conns)
  await send(room, conns.get(room.state.hostId)!, { type: 'CALL_VOTE' })
  const ids = Object.keys(room.state.players)
  const imposterId = ids.find((id) => room.state.players[id].isImposter)!
  for (const [id, conn] of conns) {
    await send(room, conn, {
      type: 'CAST_VOTE',
      targetId: id === imposterId ? ids.find((x) => x !== imposterId) : imposterId,
    })
  }
  assert.equal(room.state.phase, 'reveal')
  const timeline = conns.get(ids[0]!)!.lastState().roundTimeline as {
    kind: string
    phase?: string
  }[]
  const timeouts = timeline.filter((e) => e.kind === 'timeout').map((e) => e.phase)
  assert.deepEqual(timeouts, ['clue_write', 'voting'])
  assert.ok(timeline.some((e) => e.kind === 'skip_return'))
})

async function strictRoom(t: TestContext, ids = ['ada', 'grace', 'linus']) {
  const timers = fakeTimers(t)
  const room = makeRoom()
  const conns = await joinAll(room, ids)
  await send(room, conns.get(room.state.hostId)!, {
    type: 'SET_GAME_SETTINGS',
    strictTurnOrder: true,
  })
  const { imposterId, crewIds } = await startWithWords(room, conns)
  return { timers, room, conns, imposterId, crewIds }
}

test('strict turn order: deterministic order, one clue at a time', async (t) => {
  const { room, conns } = await strictRoom(t, ['linus', 'ada', 'grace'])
  assert.equal(room.state.gameSettings.strictTurnOrder, true)
  assert.deepEqual(room.state.turnOrder, ['ada', 'grace', 'linus'])
  assert.equal(room.state.currentTurnId, 'ada')
  // Out of turn: rejected, no clue recorded.
  await send(room, conns.get('grace')!, { type: 'SUBMIT_CLUE', text: 'early' })
  assert.equal(room.state.currentTurnId, 'ada')
  assert.equal(conns.get('ada')!.lastState().cluesSubmitted.grace, false)
  assert.ok(
    conns.get('grace')!.sent.some((raw) => raw.includes('NOT_YOUR_TURN')),
    'out-of-turn submit gets NOT_YOUR_TURN'
  )
  await send(room, conns.get('ada')!, { type: 'SUBMIT_CLUE', text: 'orchard' })
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.currentTurnId, 'grace')
  await send(room, conns.get('grace')!, { type: 'SUBMIT_CLUE', text: 'citrus' })
  assert.equal(room.state.currentTurnId, 'linus')
  await send(room, conns.get('linus')!, { type: 'SUBMIT_CLUE', text: 'tree' })
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.currentTurnId, null)
  assert.deepEqual(room.state.revealedClues, {
    ada: 'orchard',
    grace: 'citrus',
    linus: 'tree',
  })
})

test('strict turn order: per-turn timeout records a skipped clue and advances', async (t) => {
  const { timers, room, conns } = await strictRoom(t)
  assert.equal(room.state.currentTurnId, 'ada')
  timers.tick(room.state.gameSettings.writeSeconds * 1000)
  assert.equal(room.state.phase, 'clue_write')
  assert.equal(room.state.currentTurnId, 'grace')
  await send(room, conns.get('grace')!, { type: 'SUBMIT_CLUE', text: 'citrus' })
  timers.tick(room.state.gameSettings.writeSeconds * 1000)
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues.ada, '')
  assert.equal(room.state.revealedClues.grace, 'citrus')
  assert.equal(room.state.revealedClues.linus, '')
})

test('strict turn order: spectators are skipped and cannot take a turn', async (t) => {
  const { room, conns } = await strictRoom(t)
  const spectator = await join(room, 'watcher')
  assert.ok(!room.state.turnOrder.includes('watcher'))
  await send(room, spectator, { type: 'SUBMIT_CLUE', text: 'sneaky' })
  assert.equal(room.state.currentTurnId, 'ada')
  for (const id of ['ada', 'grace', 'linus']) {
    await send(room, conns.get(id)!, { type: 'SUBMIT_CLUE', text: 'round' })
  }
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues.watcher, undefined)
})

test('strict turn order: disconnect mid-turn past grace advances the turn', async (t) => {
  // Four seats: losing one of three would void the round instead.
  const { timers, room, conns } = await strictRoom(t, ['ada', 'grace', 'linus', 'margaret'])
  // Keep the imposter out of the leaving seat, which would also void it.
  for (const p of Object.values(room.state.players) as { id: string; isImposter: boolean }[]) {
    p.isImposter = p.id === 'linus'
  }
  assert.equal(room.state.currentTurnId, 'ada')
  const adaConn = conns.get('ada')!
  room._conns = room._conns.filter((c: FakeConnection) => c !== adaConn)
  room.onClose(adaConn)
  // Inside grace the turn is still ada's (reconnect returns her to it).
  timers.tick(10_000)
  assert.equal(room.state.currentTurnId, 'ada')
  const rejoined = await join(room, 'ada')
  assert.equal(room.state.currentTurnId, 'ada')
  await send(room, rejoined, { type: 'SUBMIT_CLUE', text: 'back' })
  assert.equal(room.state.currentTurnId, 'grace')
  // Now grace (the player) disconnects mid-turn and never returns:
  // per-turn timeout skips her, then grace expiry removes her.
  const graceConn = conns.get('grace')!
  room._conns = room._conns.filter((c: FakeConnection) => c !== graceConn)
  room.onClose(graceConn)
  timers.tick(room.state.gameSettings.writeSeconds * 1000)
  assert.equal(room.state.currentTurnId, 'linus')
  timers.tick(45_000)
  assert.equal(room.state.players.grace, undefined)
  await send(room, conns.get('linus')!, { type: 'SUBMIT_CLUE', text: 'tree' })
  await send(room, conns.get('margaret')!, { type: 'SUBMIT_CLUE', text: 'pip' })
  assert.equal(room.state.phase, 'clue_reveal')
  assert.equal(room.state.revealedClues.ada, 'back')
})

test('strict turn order is off by default and simultaneous clues still work', async (t) => {
  const { room, conns } = await startedRoom(t)
  assert.equal(room.state.gameSettings.strictTurnOrder, false)
  assert.deepEqual(room.state.turnOrder, [])
  assert.equal(room.state.currentTurnId, null)
  await submitAllClues(room, conns)
  assert.equal(room.state.phase, 'clue_reveal')
})
