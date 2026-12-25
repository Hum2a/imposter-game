import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { claimNewBadges, keepLocalRound, localRounds } from '../src/lib/local-record.ts'
import { badgeProgress, earnedBadges, factFromRow, newBadges, rate, readFacts, summarise, type RoundFact } from '../src/lib/player-record.ts'

const fact = (over: Partial<RoundFact> = {}): RoundFact => ({ w: true, i: false, v: 'right', n: 5, r: 'caught_imposter', h: false, k: 'food', ...over })
const win = fact()
const loss = fact({ w: false, v: 'wrong' })
const lie = fact({ i: true, v: 'wrong', r: 'wrong_accusation' })
const times = (n: number, f: RoundFact) => Array.from({ length: n }, () => f)

const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
} as Storage
beforeEach(() => store.clear())

test('the numbers add up', () => {
  assert.deepEqual(summarise([win, win, loss, lie, fact({ v: 'skip' }), fact({ i: true, w: false })]), {
    rounds: 6,
    crew: { played: 4, won: 3 },
    imposter: { played: 2, won: 1 },
    votes: { cast: 3, right: 2 },
    streak: { now: 0, best: 2 },
  })
  assert.equal(rate(2, 3), 67)
  assert.equal(rate(0, 0), null, 'no rounds is not zero percent')
  assert.equal(summarise([]).streak.best, 0)
})

test('each badge is earned by what it says, and not one round sooner', () => {
  const earns = (id: string, rounds: RoundFact[], almost: RoundFact[]) => {
    assert.ok(earnedBadges(rounds).includes(id as never), `${id} earned`)
    assert.ok(!earnedBadges(almost).includes(id as never), `${id} not yet`)
  }
  earns('first_round', [loss], [])
  earns('first_catch', [win], [fact({ v: 'wrong' }), fact({ w: false }), lie])
  earns('first_lie', [lie], [win])
  earns('both_sides', [win, lie], [win, win])
  earns('word_thief', [fact({ i: true, r: 'imposter_stole' })], [lie])
  earns('framed', [lie], [fact({ i: true, r: 'imposter_stole' })])
  earns('hawk_eye', [win, win, fact({ v: 'skip' }), lie, win], [win, win, loss, win])
  earns('detective', times(10, win), times(9, win))
  earns('perfect_liar', [lie, win, lie, loss, lie], [lie, lie, fact({ i: true, w: false }), lie])
  earns('hot_streak', [win, lie, win], [win, win, loss, win])
  earns('untouchable', times(7, win), times(6, win))
  earns('full_house', [fact({ n: 8 })], [fact({ n: 7 })])
  earns('good_host', times(10, fact({ h: true })), times(9, fact({ h: true })))
  earns('well_read', ['a', 'b', 'c', 'd', 'e'].map((k) => fact({ k })), ['a', 'b', 'c', 'd', 'a'].map((k) => fact({ k })))
  earns('regular', times(50, loss), times(49, loss))
  assert.ok(badgeProgress([]).length >= 12)
  assert.ok(badgeProgress([]).every((b) => b.done === 0 && !b.earned))
})

test('a badge is announced once, and old ones quietly', () => {
  assert.deepEqual(newBadges([win], []), ['first_round', 'first_catch'])
  // Somebody with a history opens the new version: only this round's badge is news.
  const old = [win, win, lie, loss]
  assert.deepEqual(claimNewBadges([...old, fact({ n: 9 })]), ['full_house'])
  assert.deepEqual(claimNewBadges([...old, fact({ n: 9 })]), [])
  assert.deepEqual(claimNewBadges([...old, fact({ n: 9 }), fact({ i: true, r: 'imposter_stole' })]), ['word_thief'])
})

test('a browser keeps its own rounds, each one once', () => {
  assert.equal(keepLocalRound('room:1:1', win), true)
  assert.equal(keepLocalRound('room:1:1', win), false, 'a refresh')
  assert.equal(keepLocalRound('room:2:2', loss), true)
  assert.deepEqual(localRounds(), [win, loss])
  store.set('imposter_record', '{"rounds":[{"w":1},null,"x"],"last":5}')
  assert.deepEqual(localRounds(), [])
  store.set('imposter_record', 'null')
  assert.deepEqual(localRounds(), [])
  assert.deepEqual(readFacts('nope'), [])
})

test('a saved round reads back as the same fact', () => {
  const row = {
    winner: 'crew', was_imposter: false, voted_for: 'p2', vote_was_skip: false, imposter_player_id: 'p2',
    imposter_display_name: 'Bob & Cat', voted_target_name: 'Bob', player_count: 5, reveal_reason: 'caught_imposter', was_host: null, word_pack_id: 'food',
  }
  assert.deepEqual(factFromRow(row), win)
  assert.equal(factFromRow({ ...row, voted_for: 'p3', voted_target_name: 'Cat' }).v, 'right', 'the second imposter')
  assert.equal(factFromRow({ ...row, voted_for: 'p4', voted_target_name: 'Dot' }).v, 'wrong')
  assert.equal(factFromRow({ ...row, voted_for: '__SKIP__', vote_was_skip: true }).v, 'skip')
  assert.equal(factFromRow({ ...row, voted_for: null, voted_target_name: null, imposter_player_id: null }).v, 'none')
  assert.equal(factFromRow({ ...row, winner: 'none' }).w, false)
})
