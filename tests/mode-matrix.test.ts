import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { dealSpecialRoles, imposterCountFor, pickTwist, type Role } from '../server/src/game-rules.ts'
import { PRESETS } from '../src/data/presets.ts'
import { ruleNotes, RULE_SWITCHES } from '../src/lib/rules.ts'
import { disconnect, joinAll, makeRoom, send, type FakeConnection, type Room } from './helpers/room-harness.ts'

const settings = (on: object) => ({ ...PRESETS.classic, finalGuess: false, ...on })
const IDS = ['ada', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal']

test('the lobby’s notes match what the server deals, at every size of table', () => {
  const all: Role[] = ['detective', 'jester', 'decoy']
  for (let players = 1; players <= 20; players++) {
    for (const twoImposters of [false, true]) {
      const notes = ruleNotes(settings({ twoImposters, roleDetective: true, roleJester: true, roleDecoy: true }), players)
      const imposters = imposterCountFor(players, true)
      assert.equal(Boolean(notes.twoImposters), imposters < 2, `two imposters at ${players}`)
      assert.equal(Boolean(notes.chaosRounds), pickTwist({ enabled: true, players, normalRounds: 9, roundsCompleted: 9 }, () => 0) === null)
      const crew = Array.from({ length: Math.max(0, players - imposterCountFor(players, twoImposters)) }, (_, i) => String(i))
      const dealt = dealSpecialRoles(crew, all).size
      const said = notes.roleJester === undefined ? 3 : (notes.roleJester.count ?? 0)
      assert.equal(said, dealt, `roles at ${players}, two imposters ${twoImposters}`)
    }
  }
})

test('the guide names every rule of the lobby', () => {
  const guide = readFileSync('docs/GAME_MODES.md', 'utf8')
  assert.deepEqual(RULE_SWITCHES.filter((id) => !guide.includes(`\`${id}\``)), [])
})

test('points and series are never on together', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const host = (await joinAll(room, ['ada'])).get('ada')
  for (const [first, second] of [[{ matchTarget: 10 }, { seriesRounds: 3 }], [{ seriesRounds: 3 }, { matchTarget: 10 }], [{}, { matchTarget: 10, seriesRounds: 3 }]]) {
    await send(room, host!, { type: 'SET_GAME_SETTINGS', ...first })
    await send(room, host!, { type: 'SET_GAME_SETTINGS', ...second })
    const { matchTarget, seriesRounds } = room.state.gameSettings
    assert.equal([matchTarget, seriesRounds].filter((n) => n > 0).length, 1)
  }
  disconnect(room, host!)
})

function clue(room: Room) {
  const m = room.state.mutator
  if (m?.kind === 'emoji') return '🍕'
  if (m?.kind === 'starts_with') return `${m.value}y`
  return m?.kind === 'banned_letter' ? 'my' : 'thing'
}

/** Everybody does the obvious thing until there is a result. Returns the parts of the round that came by. */
async function playOut(room: Room, seats: Map<string, FakeConnection>) {
  const seen: string[] = []
  const host = () => seats.get(room.state.hostId)!
  for (let step = 0; room.state.phase !== 'reveal'; step++) {
    const phase = room.state.phase as string
    assert.ok(step < 60, `stuck in ${phase} after ${seen.join(', ')}`)
    if (seen.at(-1) !== phase) seen.push(phase)
    if (phase === 'clue_write') {
      const turn = room.state.currentTurnId as string | null
      if (turn) await send(room, seats.get(turn)!, { type: 'SUBMIT_CLUE', text: clue(room) })
      else for (const c of seats.values()) await send(room, c, { type: 'SUBMIT_CLUE', text: clue(room) })
    } else if (phase === 'clue_reveal' || phase === 'discussion') await send(room, host(), { type: 'CALL_VOTE' })
    else if (phase === 'voting') {
      const accused = IDS.find((id) => room.state.players[id].isImposter) ?? 'ada'
      for (const [id, c] of seats) await send(room, c, { type: 'CAST_VOTE', targetId: id === accused ? IDS.find((x) => x !== id) : accused, wager: 1 })
    } else if (phase === 'defence') {
      await send(room, seats.get(room.state.defendantId)!, { type: 'DEFEND', text: 'not me' })
      room.resolveVotes()
    } else if (phase === 'final_guess') await send(room, seats.get(room.state.accusedId)!, { type: 'SUBMIT_GUESS', text: 'nope' })
  }
  return seen
}

test('every pair of rules plays to a result, twice in a row, and everybody learns only their own part', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const rules = [...RULE_SWITCHES.map((id) => ({ [id]: true })), { discussionSeconds: 30 }, { seriesRounds: 3 }, { matchTarget: 5 }]
  for (const [i, one] of rules.entries()) {
    for (const two of rules.slice(i)) {
      const name = Object.keys({ ...one, ...two }).join(' + ')
      const room = makeRoom()
      const seats = await joinAll(room, IDS)
      // Old enough for a chaos round.
      room.normalRounds = 3
      Object.assign(room.state.stats, { roundsCompleted: 1, crewWins: 1 })
      await send(room, seats.get('ada')!, { type: 'SET_GAME_SETTINGS', ...settings({ ...one, ...two }) })
      try {
        await send(room, seats.get('ada')!, { type: 'START_GAME' })
        for (const [id, c] of seats) {
          const view = JSON.parse(c.sent.at(-1)!)
          for (const p of Object.values(view.players) as { id: string; isImposter: boolean; role: string | null }[]) {
            if (p.id !== id) assert.deepEqual([p.isImposter, p.role], [false, null], 'a role leaked')
          }
        }
        const seen = await playOut(room, seats)
        if ('defence' in { ...one, ...two }) assert.ok(seen.includes('defence'), seen.join())
        if ('discussionSeconds' in { ...one, ...two }) assert.ok(seen.includes('discussion'), seen.join())
        await send(room, seats.get(room.state.hostId)!, { type: 'NEXT_ROUND' })
        assert.equal(room.state.phase, 'clue_write', 'no next round')
        await playOut(room, seats)
      } catch (err) {
        throw new Error(name, { cause: err })
      } finally {
        for (const c of seats.values()) disconnect(room, c)
        room.endGame()
      }
    }
  }
})
