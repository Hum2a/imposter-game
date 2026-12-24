import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  disconnect,
  joinAll,
  makeRoom,
  restartRoom,
  send,
  startWithWords,
  submitAllClues,
} from './helpers/room-harness.ts'
import {
  cleanDefence,
  DISCUSSION_SECONDS,
  PHRASES,
  PHRASES_ABOUT,
  resolveVoteOutcome,
} from '../server/src/game-rules.ts'
import { DISCUSSION_SECONDS as CLIENT_SECONDS } from '../src/data/presets.ts'
import { PHRASES_ABOUT as CLIENT_ABOUT, PHRASES_PLAIN } from '../src/types/game.ts'

const IDS = ['ada', 'bob', 'cat', 'dan']

async function table(t: TestContext, settings: Record<string, unknown>, env = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom(env, storage)
  const conns = await joinAll(room, IDS)
  await send(room, conns.get('ada')!, { type: 'SET_GAME_SETTINGS', ...settings })
  const { imposterId, crewIds } = await startWithWords(room, conns)
  const say = (id: string, msg: Record<string, unknown>) => send(room, conns.get(id)!, msg)
  const vote = (id: string, targetId: string, wager?: number) =>
    say(id, { type: 'CAST_VOTE', targetId, wager })
  const [a, b, c] = crewIds as [string, string, string]
  /** a stands accused with two votes; one vote each for b and the imposter. */
  const accuseCrew = async () => {
    await submitAllClues(room, conns)
    await say('ada', { type: 'CALL_VOTE' })
    await vote(b, a)
    await vote(imposterId, a)
    await vote(c, imposterId)
    await vote(a, b)
  }
  return { room, conns, storage, imposterId, a, b, c, say, vote, accuseCrew }
}

test('lobby, client and server agree on lengths and phrases', () => {
  assert.deepEqual(CLIENT_SECONDS, DISCUSSION_SECONDS)
  assert.deepEqual([...CLIENT_ABOUT], [...PHRASES_ABOUT])
  assert.deepEqual([...CLIENT_ABOUT, ...PHRASES_PLAIN], [...PHRASES])
})

test('discussion: everyone has a turn, the timer opens the vote', async (t) => {
  const { room, conns, say } = await table(t, { discussionSeconds: 60 })
  await submitAllClues(room, conns)
  await say('cat', { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'discussion')
  assert.deepEqual([...room.state.speakingOrder].sort(), IDS)
  t.mock.timers.tick(59_000)
  assert.equal(room.state.phase, 'discussion')
  t.mock.timers.tick(1_000)
  assert.equal(room.state.phase, 'voting')
  assert.equal(room.state.talkEndsAt, null)
  assert.ok(room.state.voteEndsAt > Date.now())
})

test('discussion: any player can open the vote early, and it is off by default', async (t) => {
  await t.test('early', async (t) => {
    const { room, conns, say } = await table(t, { discussionSeconds: 120, maxClueRounds: 1 })
    await submitAllClues(room, conns)
    await say('ada', { type: 'CONTINUE_CLUE_REVEAL' })
    assert.equal(room.state.phase, 'discussion')
    await say('dan', { type: 'CALL_VOTE' })
    assert.equal(room.state.phase, 'voting')
    t.mock.timers.tick(89_000)
    assert.equal(room.state.phase, 'voting', 'the old talk timer is gone')
  })
  await t.test('off', async (t) => {
    const { room, conns, say } = await table(t, {})
    await submitAllClues(room, conns)
    await say('ada', { type: 'CALL_VOTE' })
    assert.equal(room.state.phase, 'voting')
  })
})

test('quick phrases are checked, limited and seen by all', async (t) => {
  const { room, conns, say } = await table(t, { discussionSeconds: 60 })
  await say('ada', { type: 'SAY', phrase: 'unsure' })
  assert.deepEqual(room.state.phrases, [], 'only during a discussion')
  await submitAllClues(room, conns)
  await say('ada', { type: 'CALL_VOTE' })
  for (const bad of [
    { phrase: 'rude words' },
    { phrase: 'suspect' },
    { phrase: 'suspect', targetId: 'nobody' },
    { phrase: 'suspect', targetId: 'ada' },
    { phrase: { a: 1 } },
  ]) {
    await say('ada', { type: 'SAY', ...bad })
  }
  assert.deepEqual(room.state.phrases, [])
  await say('ada', { type: 'SAY', phrase: 'suspect', targetId: 'bob' })
  for (let i = 0; i < 9; i++) await say('ada', { type: 'SAY', phrase: 'notMe' })
  assert.equal(room.state.phrases.length, 6)
  assert.deepEqual(conns.get('dan')!.lastState().phrases[0], {
    playerId: 'ada',
    phrase: 'suspect',
    targetId: 'bob',
  })
})

test('a defence can turn the vote, and ballots stay secret meanwhile', async (t) => {
  const { room, conns, imposterId, a, b, c, say, vote, accuseCrew } = await table(t, { defence: true })
  await accuseCrew()
  assert.equal(room.state.phase, 'defence')
  assert.equal(room.state.defendantId, a)
  await say(b, { type: 'DEFEND', text: 'I speak for them' })
  assert.equal(room.state.defenceText, null, 'only the accused speaks')
  await say(a, { type: 'DEFEND', text: '  ask about\n their clue ' })
  assert.equal(room.state.defenceText, 'ask about their clue')
  await vote(b, imposterId)
  assert.deepEqual(conns.get(c)!.lastState().votes, { [c]: imposterId })
  assert.equal(conns.get(c)!.lastState().players[b].votedFor, null)
  t.mock.timers.tick(10_000)
  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.revealReason, 'caught_imposter')
})

test('nothing stretches the defence past 25 seconds, and there is only one per vote', async (t) => {
  const { room, imposterId, a, b, say, vote, accuseCrew } = await table(t, { defence: true })
  await accuseCrew()
  t.mock.timers.tick(14_000)
  await say(a, { type: 'DEFEND', text: 'wait' })
  const deadline = room.state.talkEndsAt
  t.mock.timers.tick(5_000)
  await say(a, { type: 'DEFEND', text: 'wait more' })
  // The lead moves to somebody else, who does not get a defence of their own.
  for (const target of [imposterId, a, imposterId, a, imposterId]) await vote(b, target)
  assert.equal(room.state.votes[b], imposterId, 'three changes, then the vote stays')
  assert.equal(room.state.talkEndsAt, deadline)
  assert.equal(room.state.defenceText, 'wait')
  t.mock.timers.tick(5_000)
  assert.equal(room.state.phase, 'reveal')
})

test('silence ends it after 15 seconds, and a level accused stays accused', async (t) => {
  const { room, conns, imposterId, a, b, c, say, vote } = await table(t, { defence: true })
  await submitAllClues(room, conns)
  await say('ada', { type: 'CALL_VOTE' })
  t.mock.method(Math, 'random', () => 0.99)
  await vote(b, a)
  await vote(imposterId, a)
  await vote(c, imposterId)
  await vote(a, imposterId)
  const accused = room.state.defendantId
  t.mock.method(Math, 'random', () => 0)
  t.mock.timers.tick(15_000)
  assert.equal(room.state.phase, 'reveal')
  assert.equal(room.state.voteTied, true)
  assert.equal(room.state.revealReason, accused === imposterId ? 'caught_imposter' : 'wrong_accusation')
})

test('the accused cannot say their word, or swear', async (t) => {
  assert.equal(cleanDefence('It is an A P P L E!', 'apple'), null)
  assert.equal(cleanDefence('my pal', 'apple'), 'my pal')
  assert.equal(cleanDefence('no word here', ''), 'no word here')
  assert.equal(cleanDefence('x'.repeat(200), '')!.length, 80)
  const { room, conns, a, say, accuseCrew } = await table(t, { defence: true })
  await accuseCrew()
  await say(a, { type: 'DEFEND', text: 'mine was apple' })
  assert.equal(room.state.defenceText, null)
  assert.ok(conns.get(a)!.sent.some((m) => m.includes('DEFENCE_WORD')))
  await say(a, { type: 'DEFEND', text: '' })
  assert.equal(room.state.defenceText, '')
})

test('a changed vote takes its stake along, and a skip drops it', async (t) => {
  const { room, imposterId, a, b, c, say, vote, accuseCrew } = await table(t, {
    defence: true,
    wagers: true,
  })
  room.state.scores = { [b]: 3, [c]: 3 }
  await accuseCrew()
  await vote(b, imposterId, 2)
  assert.deepEqual(room.state.wagers, { [b]: 2 })
  await say(b, { type: 'CAST_VOTE', skip: true })
  assert.deepEqual(room.state.wagers, {})
  assert.equal(room.state.phase, 'defence')
  assert.equal(room.state.defendantId, a)
})

test('a defence survives a restart', async (t) => {
  const { storage, accuseCrew } = await table(t, { defence: true })
  await accuseCrew()
  await new Promise<void>((resolve) => setImmediate(resolve))
  const next = await restartRoom(storage)
  assert.equal(next.state.phase, 'defence')
  t.mock.timers.tick(30_000)
  assert.equal(next.state.phase, 'reveal')
})

test('leaving mid-defence settles the vote without the accused', async (t) => {
  const { room, conns, a, accuseCrew } = await table(t, { defence: true })
  await accuseCrew()
  // Their connection had already dropped; the grace period ends during the defence.
  disconnect(room, conns.get(a)!)
  room.finalizePlayerDisconnect(a)
  assert.notEqual(room.state.phase, 'defence')
  assert.equal(room.state.defendantId, null)
  assert.equal(room.state.talkEndsAt, null)
})

test('a tie prefers whoever already stood accused', () => {
  const voters = ['a', 'b', 'c', 'd'].map((id) => ({ id, isImposter: id === 'b' }))
  const votes = { a: 'b', b: 'a', c: 'a', d: 'b' }
  const target = (roll: number, standing: string | null) => {
    const r = resolveVoteOutcome(voters, votes, () => roll, standing)
    return r.kind === 'accused' ? r.targetId : r.kind
  }
  assert.equal(target(0, null), 'a')
  assert.equal(target(0.9, null), 'b')
  assert.equal(target(0, 'b'), 'b')
  assert.equal(target(0, 'c'), 'a', 'not if they are no longer level')
})
