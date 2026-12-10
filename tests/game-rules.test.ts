import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isStrictMajoritySkip,
  nextRotatedHostId,
  normalizeWordPair,
  RECOMMENDED_MIN_PLAYERS,
  resolveVoteOutcome,
  validateClueText,
  VOTE_SKIP,
} from '../server/src/game-rules.ts'

const crew = (id: string) => ({ id, isImposter: false })
const imp = (id: string) => ({ id, isImposter: true })

test('strict majority skip is more than half the table', () => {
  assert.equal(isStrictMajoritySkip(2, 3), true)
  assert.equal(isStrictMajoritySkip(1, 3), false)
  assert.equal(isStrictMajoritySkip(1, 2), false)
  assert.equal(isStrictMajoritySkip(2, 2), true)
  assert.equal(isStrictMajoritySkip(0, 0), false)
})

test('majority skip returns to clues instead of ending the round', () => {
  const voters = [crew('a'), imp('b'), crew('c')]
  const votes = { a: VOTE_SKIP, b: VOTE_SKIP, c: 'b' }
  assert.deepEqual(resolveVoteOutcome(voters, votes, () => 0), { kind: 'skip_majority' })
})

test('catching the imposter is a crew win', () => {
  const voters = [crew('a'), imp('b'), crew('c')]
  const votes = { a: 'b', b: 'a', c: 'b' }
  assert.deepEqual(resolveVoteOutcome(voters, votes, () => 0), {
    kind: 'accused',
    targetId: 'b',
    wasImposter: true,
    tied: false,
  })
})

test('a wrong accusation lets the imposter win', () => {
  const voters = [crew('a'), imp('b'), crew('c')]
  const votes = { a: 'c', b: 'c', c: 'a' }
  const outcome = resolveVoteOutcome(voters, votes, () => 0)
  assert.equal(outcome.kind, 'accused')
  if (outcome.kind !== 'accused') return
  assert.equal(outcome.targetId, 'c')
  assert.equal(outcome.wasImposter, false)
})

test('ties use the injected random roll and stay stable', () => {
  const voters = [crew('a'), imp('b'), crew('c'), crew('d')]
  const votes = { a: 'c', b: 'a', c: 'a', d: 'c' }
  const low = resolveVoteOutcome(voters, votes, () => 0)
  const high = resolveVoteOutcome(voters, votes, () => 0.99)
  assert.equal(low.kind, 'accused')
  assert.equal(high.kind, 'accused')
  if (low.kind !== 'accused' || high.kind !== 'accused') return
  assert.equal(low.tied, true)
  assert.equal(high.tied, true)
  assert.deepEqual([low.targetId, high.targetId].sort(), ['a', 'c'])
  assert.notEqual(low.targetId, high.targetId)
})

test('votes with no real target do not reveal the imposter', () => {
  const voters = [crew('a'), imp('b')]
  assert.deepEqual(resolveVoteOutcome(voters, {}, () => 0), { kind: 'no_accusation' })
  assert.deepEqual(resolveVoteOutcome([], {}, () => 0), { kind: 'empty_room' })
})

test('host rotation walks sorted ids and wraps', () => {
  assert.equal(nextRotatedHostId(['b', 'a', 'c'], 'a'), 'b')
  assert.equal(nextRotatedHostId(['b', 'a'], 'b'), 'a')
  assert.equal(nextRotatedHostId(['only'], 'only'), null)
  assert.equal(nextRotatedHostId(['b', 'a'], 'missing'), 'a')
})

test('word pairs and clues reject lookalikes and junk', () => {
  const pair = normalizeWordPair('  Pizza ', 'Burger')
  assert.deepEqual(pair, { word: 'Pizza', imposterWord: 'Burger' })
  assert.equal(normalizeWordPair('Pizza', ' pizza '), null)
  assert.equal(normalizeWordPair('', 'Burger'), null)
  assert.deepEqual(validateClueText('Ocean', true), { ok: 'Ocean' })
  assert.deepEqual(validateClueText('ice-cream', true), { err: 'CLUE_STRICT_REJECTED' })
  assert.deepEqual(validateClueText('ice-cream', false), { ok: 'ice-cream' })
  assert.deepEqual(validateClueText('two words', false), { err: 'INVALID_CLUE' })
  assert.equal(RECOMMENDED_MIN_PLAYERS, 3)
})
