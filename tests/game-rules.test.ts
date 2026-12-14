import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  isStrictMajoritySkip,
  nextRotatedHostId,
  normalizeWordPair,
  RECOMMENDED_MIN_PLAYERS,
  redactSecretsForViewer,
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

test('a crew socket cannot see who the imposter is or the other word', () => {
  const players = {
    crew: { id: 'crew', name: 'Ada', isImposter: false, isSpectator: false },
    spy: { id: 'spy', name: 'Bea', isImposter: true, isSpectator: false },
  }
  const view = redactSecretsForViewer('clue_write', 'ORCHARD', 'LANTERN', players, 'crew')
  assert.equal(view.word, 'ORCHARD')
  assert.equal(view.imposterWord, '')
  assert.equal(view.players.crew?.isImposter, false)
  assert.equal(view.players.spy?.isImposter, false)
  assert.equal(JSON.stringify(view).includes('LANTERN'), false)
  assert.equal(players.spy.isImposter, true)
})

test('the imposter socket gets only their word and their own role', () => {
  const players = {
    crew: { id: 'crew', name: 'Ada', isImposter: false },
    spy: { id: 'spy', name: 'Bea', isImposter: true },
  }
  const view = redactSecretsForViewer('voting', 'ORCHARD', 'LANTERN', players, 'spy')
  assert.equal(view.word, '')
  assert.equal(view.imposterWord, 'LANTERN')
  assert.equal(view.players.spy?.isImposter, true)
  assert.equal(view.players.crew?.isImposter, false)
  assert.equal(JSON.stringify(view).includes('ORCHARD'), false)
})

test('spectators and unknown sockets get no role and no word until reveal', () => {
  const players = {
    crew: { id: 'crew', isImposter: false, isSpectator: false },
    spy: { id: 'spy', isImposter: true, isSpectator: false },
    watch: { id: 'watch', isImposter: false, isSpectator: true },
  }
  for (const viewerId of ['watch', undefined] as const) {
    const view = redactSecretsForViewer('clue_reveal', 'ORCHARD', 'LANTERN', players, viewerId)
    assert.equal(view.word, '')
    assert.equal(view.imposterWord, '')
    assert.equal(
      Object.values(view.players).some((p) => p.isImposter),
      false,
    )
  }
})

test('reveal sends both words and the imposter flag to every viewer', () => {
  const players = {
    crew: { id: 'crew', isImposter: false },
    spy: { id: 'spy', isImposter: true },
  }
  const view = redactSecretsForViewer('reveal', 'ORCHARD', 'LANTERN', players, 'crew')
  assert.equal(view.word, 'ORCHARD')
  assert.equal(view.imposterWord, 'LANTERN')
  assert.equal(view.players.spy?.isImposter, true)
  assert.equal(view.players.crew?.isImposter, false)
})

test('clue turn order is sorted and skips spectators', async () => {
  const { clueTurnOrder, nextClueTurnId } = await import('../server/src/game-rules.ts')
  const players = {
    linus: { id: 'linus' },
    ada: { id: 'ada' },
    watcher: { id: 'watcher', isSpectator: true },
    grace: { id: 'grace' },
  }
  assert.deepEqual(clueTurnOrder(players), ['ada', 'grace', 'linus'])
  const order = clueTurnOrder(players)
  assert.equal(nextClueTurnId(order, {}, players), 'ada')
  assert.equal(nextClueTurnId(order, { ada: 'x' }, players), 'grace')
  // Removed (past-grace) and spectating players are skipped.
  const rest = { ...players }
  delete (rest as Record<string, unknown>).grace
  assert.equal(nextClueTurnId(order, { ada: 'x' }, rest), 'linus')
  assert.equal(nextClueTurnId(order, { ada: 'x', grace: '', linus: 'y' }, players), null)
})
