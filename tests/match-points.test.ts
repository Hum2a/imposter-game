import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  clampWager,
  compareStandings,
  MATCH_TARGETS,
  SERIES_ROUNDS,
  scoreRound,
  totalPoints,
  type Role,
} from '../server/src/game-rules.ts'
import { MATCH_TARGETS as CLIENT_TARGETS, SERIES_ROUNDS as CLIENT_SERIES } from '../src/data/presets.ts'
import { championText, compareStandings as clientCompare } from '../src/lib/champion-card.ts'
import {
  disconnect,
  joinAll,
  makeRoom,
  restartRoom,
  send,
  startWithWords,
  submitAllClues,
} from './helpers/room-harness.ts'

const player = (id: string, isImposter = false, role: Role | null = null) => ({ id, isImposter, role })
const TABLE = [
  player('imp', true),
  player('ann'),
  player('ben'),
  player('jes', false, 'jester'),
  player('dec', false, 'decoy'),
]
const VOTES = { imp: 'ann', ann: 'imp', ben: 'ann', jes: 'imp', dec: 'imp' }
const score = (
  reason: Parameters<typeof scoreRound>[0]['reason'],
  wagers: Record<string, number> = {}
) => scoreRound({ reason, players: TABLE, votes: VOTES, wagers, accusedId: 'imp' })

test('points for each result', () => {
  assert.deepEqual(score('caught_imposter'), {
    ann: { win: 2, vote: 1 },
    ben: { win: 2 },
    jes: { vote: 1 },
  })
  assert.deepEqual(score('wrong_accusation'), {
    imp: { win: 3 },
    ann: { vote: 1 },
    jes: { vote: 1 },
    dec: { win: 3 },
  })
  assert.deepEqual(score('imposter_stole'), {
    imp: { win: 2, guess: 1 },
    ann: { vote: 1 },
    jes: { vote: 1 },
    dec: { win: 2 },
  })
  assert.deepEqual(score('jester_won', { ann: 3 }), { jes: { win: 3 } })
})

test('stakes: crew bet on their vote, the imposter side bets on the bluff', () => {
  const all = { imp: 2, ann: 3, ben: 1, dec: 1 }
  const stakes = (reason: 'caught_imposter' | 'wrong_accusation' | 'imposter_stole') => {
    const points = score(reason, all)
    return Object.keys(all).map((id) => points[id]?.wager)
  }
  assert.deepEqual(stakes('caught_imposter'), [-2, 3, -1, -1])
  assert.deepEqual(stakes('wrong_accusation'), [2, 3, -1, 1])
  assert.deepEqual(stakes('imposter_stole'), [-2, 3, -1, -1])
  assert.equal(totalPoints({ win: 2, wager: -3 }), -1)
})

test('a stake is a whole number between 1 and 3 that the voter can afford', () => {
  for (const bad of [undefined, null, '2', 0, -1, 1.5, NaN, Infinity]) {
    assert.equal(clampWager(bad, 9), 0, String(bad))
  }
  assert.equal(clampWager(99, 9), 3)
  assert.equal(clampWager(3, 2), 2)
  assert.equal(clampWager(1, 0), 0)
})

test('lobby and server offer the same match lengths', () => {
  assert.deepEqual(CLIENT_TARGETS, MATCH_TARGETS)
  assert.deepEqual(CLIENT_SERIES, SERIES_ROUNDS)
})

const IDS = ['ada', 'bob', 'cat', 'dan']

async function table(t: TestContext, settings: Record<string, unknown> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', ...settings })
  const { imposterId } = await startWithWords(room, conns)
  const crew = IDS.filter((id) => id !== imposterId)
  const toVote = async () => {
    await submitAllClues(room, conns)
    await send(room, host, { type: 'CALL_VOTE' })
  }
  const vote = (id: string, targetId: string, wager?: unknown) =>
    send(room, conns.get(id)!, { type: 'CAST_VOTE', targetId, wager })
  /** Everybody votes for the imposter, who votes for the first crew member. */
  const catchImposter = async (wager?: unknown) => {
    await toVote()
    for (const id of crew) await vote(id, imposterId, wager)
    await vote(imposterId, crew[0]!)
  }
  return { room, conns, host, storage, imposterId, crew, toVote, vote, catchImposter }
}

test('first to the target wins, ties share it, and the next round is a new match', async (t) => {
  const { room, conns, host, crew, catchImposter } = await table(t, { matchTarget: 5 })
  room.state.scores = { [crew[0]!]: 2, [crew[1]!]: 2, [crew[2]!]: 1 }
  await catchImposter()
  assert.equal(room.state.scores[crew[0]!], 5)
  assert.deepEqual(
    room.state.matchWinners.map((w: { id: string }) => w.id).sort(),
    crew.slice(0, 2).sort()
  )
  assert.equal(conns.get(crew[2]!)!.lastState().matchWinners.length, 2)
  await send(room, host, { type: 'NEXT_ROUND' })
  assert.deepEqual(room.state.scores, {})
  assert.deepEqual(room.state.matchWinners, [])
  assert.deepEqual(room.state.roundPoints, {})
})

test('without a target points keep adding up and nobody wins the match', async (t) => {
  const { room, host, crew, catchImposter } = await table(t)
  room.state.scores = { [crew[0]!]: 50 }
  await catchImposter()
  await send(room, host, { type: 'NEXT_ROUND' })
  assert.equal(room.state.scores[crew[0]!], 53)
  assert.deepEqual(room.state.matchWinners, [])
})

test('back to lobby clears the scores and keeps the finished table to look at', async (t) => {
  const { room, host, crew, imposterId, catchImposter } = await table(t)
  await catchImposter()
  await send(room, host, { type: 'BACK_TO_LOBBY' })
  assert.deepEqual(room.state.scores, {})
  const last = room.state.lastMatch as { id: string; points: number }[]
  assert.equal(last.length, 4)
  assert.equal(last[0]!.points, 3)
  assert.equal(last.find((s) => s.id === imposterId)!.points, 0)
  assert.ok(crew.includes(last[0]!.id))
})

test('stakes stay secret, settle at reveal and never go below zero', async (t) => {
  const { room, conns, crew, imposterId, toVote, vote } = await table(t, { wagers: true })
  const [a, b, c] = crew as [string, string, string]
  room.state.scores = { [a]: 2, [b]: 1 }
  await toVote()
  await vote(a, imposterId, 3)
  await vote(b, a, 3)
  assert.deepEqual(room.state.wagers, { [a]: 2, [b]: 1 })
  assert.deepEqual(conns.get(a)!.lastState().wagers, { [a]: 2 })
  assert.deepEqual(conns.get(c)!.lastState().wagers, {})
  await vote(c, imposterId, 3)
  await vote(imposterId, b)
  assert.equal(room.state.revealReason, 'caught_imposter')
  assert.deepEqual(conns.get(c)!.lastState().wagers, { [a]: 2, [b]: 1 })
  assert.equal(room.state.scores[a], 2 + 2 + 1 + 2, 'balance, win, good vote, stake')
  assert.equal(room.state.scores[b], 1 + 2 - 1, 'balance, win, lost stake')
})

test('skips carry no stake, and stakes do nothing when switched off', async (t) => {
  await t.test('skip', async (t) => {
    const { room, conns, crew, toVote } = await table(t, { wagers: true })
    room.state.scores = { [crew[0]!]: 3 }
    await toVote()
    await send(room, conns.get(crew[0]!)!, { type: 'CAST_VOTE', skip: true, wager: 3 })
    assert.deepEqual(room.state.wagers, {})
    assert.equal(room.state.players[crew[0]!].hasVoted, true)
  })
  await t.test('off', async (t) => {
    const { room, crew, imposterId, toVote, vote } = await table(t)
    room.state.scores = { [crew[0]!]: 3 }
    await toVote()
    await vote(crew[0]!, imposterId, 3)
    assert.deepEqual(room.state.wagers, {})
  })
})

test('a player who leaves takes no stake with them, and a restart keeps the points', async (t) => {
  const { room, conns, storage, crew, imposterId, toVote, vote } = await table(t, { wagers: true })
  room.state.scores = { [crew[0]!]: 3, [crew[1]!]: 2 }
  await toVote()
  await vote(crew[0]!, imposterId, 2)
  await new Promise<void>((resolve) => setImmediate(resolve))
  const next = await restartRoom(storage)
  assert.equal(next.state.scores[crew[1]!], 2)
  assert.deepEqual(next.state.wagers, { [crew[0]!]: 2 })
  disconnect(room, conns.get(crew[0]!)!)
  t.mock.timers.tick(45_000)
  assert.deepEqual(room.state.wagers, {})
  assert.equal(room.state.scores[crew[0]!], 3)
})

test('ties are settled by rounds won, then good votes, the same way on both sides', () => {
  const row = (id: string, points: number, wins?: number, votes?: number) => ({ id, name: id, points, wins, votes })
  const rows = [row('d', 4, 2, 1), row('c', 6, 1, 3), row('b', 6, 2, 0), row('a', 6, 2, 2)]
  for (const compare of [compareStandings, clientCompare]) {
    assert.equal([...rows].sort(compare).map((r) => r.id).join(''), 'abcd')
    assert.equal(compare(row('x', 5), row('y', 5)), 0)
  }
  assert.equal(
    championText({ heading: 'Ada wins', rows: [{ name: 'Ada', points: '6 points' }], url: 'x.test' }),
    '🏆 Ada wins\nAda: 6 points\nx.test'
  )
})

test('a series ends after its last scored round and the tie-break picks the champion', async (t) => {
  const { room, host, storage, crew, catchImposter } = await table(t, { seriesRounds: 3 })
  const [a, b, c] = crew as [string, string, string]
  room.state.roundsScored = 1
  room.state.scores = { [a]: 3, [b]: 3, [c]: 1 }
  room.state.tally = { [a]: { wins: 1, votes: 0 }, [b]: { wins: 1, votes: 1 }, [c]: { wins: 0, votes: 1 } }
  await catchImposter()
  assert.equal(room.state.roundsScored, 2)
  assert.deepEqual(room.state.matchWinners, [], 'not over yet')
  // A restart keeps the series.
  await new Promise<void>((resolve) => setImmediate(resolve))
  const restarted = await restartRoom(storage)
  assert.equal(restarted.state.roundsScored, 2)
  assert.deepEqual(restarted.state.tally[b], { wins: 2, votes: 2 })
  // Straight to the last result: same round again.
  room.awardPoints('caught_imposter')
  assert.deepEqual(room.state.matchWinners.map((w: { id: string }) => w.id), [b])
  await send(room, host, { type: 'NEXT_ROUND' })
  assert.equal(room.state.roundsScored, 0)
  assert.deepEqual(room.state.tally, {})
  assert.deepEqual(room.state.scores, {})
})

test('a room has a points target or a series, never both, and only listed lengths', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const host = (await joinAll(room, ['ada'])).get('ada')!
  const set = async (settings: Record<string, unknown>) => {
    await send(room, host, { type: 'SET_GAME_SETTINGS', ...settings })
    const { matchTarget, seriesRounds } = room.state.gameSettings
    return [matchTarget, seriesRounds]
  }
  assert.deepEqual(await set({ seriesRounds: 5 }), [0, 5])
  assert.deepEqual(await set({ seriesRounds: 4 }), [0, 5])
  assert.deepEqual(await set({ matchTarget: 10 }), [10, 0])
  assert.deepEqual(await set({ matchTarget: 0, seriesRounds: 3 }), [0, 3])
  assert.deepEqual(await set({ matchTarget: 0, seriesRounds: 0 }), [0, 0])
})
