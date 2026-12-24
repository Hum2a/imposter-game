import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  connect,
  disconnect,
  join,
  makeRoom,
  seatKeyFor,
  send,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'
import { validateClueText, WHEEL_IDS, type ClueMutator } from '../server/src/game-rules.ts'

/** A clue that follows this round's extra rule. */
function clueFor(mutator: ClueMutator | null): string {
  if (mutator?.kind === 'emoji') return '🍕'
  if (mutator?.kind === 'starts_with') return `${mutator.value}y`
  return mutator?.kind === 'banned_letter' ? 'my' : 'thing'
}

/**
 * Plays many games with random, often illegal, moves and checks the rules after
 * every one. A failure prints its seed; rerun it with RANDOM_PLAY_SEED=<seed>.
 */
const ONLY = process.env.RANDOM_PLAY_SEED
const SEEDS = ONLY ? [Number(ONLY)] : Array.from({ length: 400 }, (_, i) => i + 1)
const STEPS = 150
const IDS = ['ada', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal']
const CREW = 'crewsecret'
const IMPOSTER = 'impsecret'

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function checkRoom(room: Room) {
  const s = room.state
  const players = Object.values(s.players) as { isImposter: boolean; isSpectator: boolean }[]
  const active = players.filter((p) => !p.isSpectator)
  if (players.length > 0) assert.ok(s.players[s.hostId], 'host is at the table')
  else assert.equal(s.phase, 'lobby', 'an empty room is a lobby')
  if (s.phase !== 'lobby') assert.ok(active.length > 0, 'a round has players')
  if (['clue_write', 'clue_reveal', 'discussion', 'voting', 'defence', 'final_guess'].includes(s.phase)) {
    const imposters = active.filter((p) => p.isImposter).length
    if (s.twist === 'no_imposter') assert.equal(imposters, 0)
    else if (s.twist === 'all_imposters') assert.equal(imposters, active.length)
    else assert.ok(imposters >= 1 && imposters <= s.imposterCount, 'imposters match the deal')
  }
  assert.equal(s.ownSettings !== null, s.wheelNow !== null, 'wheel rules are temporary')
  if (s.wheelNext) assert.equal(s.phase, 'reveal', 'the wheel only waits at reveal')
  if (s.phase === 'lobby') assert.equal(s.wheelNow, null)
  assert.equal(s.clueEndsAt !== null, s.phase === 'clue_write', 'clue deadline matches phase')
  assert.equal(s.voteEndsAt !== null, s.phase === 'voting', 'vote deadline matches phase')
  assert.equal(s.guessEndsAt !== null, s.phase === 'final_guess', 'guess deadline matches phase')
  assert.equal(s.talkEndsAt !== null, ['discussion', 'defence'].includes(s.phase), 'talk deadline')
  assert.equal(s.defendantId !== null, s.phase === 'defence', 'a defence has a defendant')
  if (s.phase === 'defence') assert.ok(s.players[s.defendantId], 'the defendant is here')
  if (s.phase === 'final_guess') assert.ok(s.players[s.accusedId]?.isImposter, 'an imposter guesses')
  assert.equal(s.stats.crewWins + s.stats.imposterWins, s.stats.roundsCompleted)
  assert.ok(s.stats.steals <= s.stats.imposterWins)
  for (const points of Object.values(s.scores) as number[]) {
    assert.ok(Number.isInteger(points) && points >= 0, `score ${points}`)
  }
  for (const [id, stake] of Object.entries(s.wagers) as [string, number][]) {
    assert.ok(stake >= 1 && stake <= 3 && id in s.votes, 'stake needs a vote')
    if (s.phase === 'voting') assert.ok(stake <= s.scores[id], 'staked more than they have')
  }
  if (s.phase === 'lobby') assert.deepEqual(s.scores, {}, 'lobby scores are clean')
}

function checkView(room: Room, conn: FakeConnection, from: number) {
  for (const raw of conn.sent.slice(from)) {
    const v = JSON.parse(raw)
    if (!v.phase || v.phase === 'reveal') continue
    // The host may preview the pair they typed, in the lobby only.
    if (v.phase === 'lobby') continue
    assert.equal(v.twist, null, 'the twist leaked')
    assert.ok(Object.keys(v.wagers).every((id) => id === v.viewerId), 'a stake leaked')
    const me = v.viewerId ? v.players[v.viewerId] : undefined
    if (me?.role !== 'detective') assert.equal(v.innocentId, null, 'the tip leaked')
    const role = !me || me.isSpectator ? 'none' : me.isImposter ? 'imposter' : 'crew'
    if (role !== 'imposter') assert.equal(v.category, null, `${role} saw the category`)
    if (role !== 'crew') assert.ok(!raw.includes(CREW), `${role} saw the crew word`)
    if (role !== 'imposter') assert.ok(!raw.includes(IMPOSTER), `${role} saw the imposter word`)
    for (const p of Object.values(v.players) as { id: string; isImposter: boolean; role: string | null }[]) {
      if (p.id === v.viewerId) continue
      assert.equal(p.isImposter, false, 'role leaked')
      assert.equal(p.role, null, 'special role leaked')
    }
    for (const voter of Object.keys(v.votes)) assert.equal(voter, v.viewerId, 'ballot leaked')
  }
}

test('random play keeps the rules and never leaks a secret', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const reached = new Set<string>()
  for (const seed of SEEDS) {
    const random = rng(seed)
    t.mock.method(Math, 'random', random)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!
    const room = makeRoom()
    const randomSettings = () => ({
      type: 'SET_GAME_SETTINGS',
      strictTurnOrder: random() < 0.5,
      rotateHostEachRound: random() < 0.5,
      twoImposters: random() < 0.5,
      finalGuess: random() < 0.7,
      categoryOnly: random() < 0.4,
      chaosRounds: random() < 0.6,
      roleDetective: random() < 0.5,
      roleJester: random() < 0.5,
      roleDecoy: random() < 0.5,
      clueMutators: random() < 0.5,
      wagers: random() < 0.7,
      matchTarget: pick([0, 5, 10]),
      seriesRounds: pick([0, 0, 3]),
      discussionSeconds: pick([0, 0, 30]),
      wordLevel: pick(['any', 'easy', 'hard']),
      defence: random() < 0.4,
      wheel: random() < 0.85,
      maxClueRounds: pick([1, 2, 5]),
    })
    const conns = new Map<string, FakeConnection>()
    const seen = new Map<FakeConnection, number>()
    const log: string[] = []
    try {
      for (const id of IDS.slice(0, 3)) conns.set(id, await join(room, id))
      // Half the tables start full, big enough for two imposters.
      if (seed % 2) for (const id of IDS.slice(3)) conns.set(id, await join(room, id))
      // Half the tables have history, so chaos rounds are allowed.
      if (seed % 4 < 2) {
        room.normalRounds = 3
        Object.assign(room.state.stats, { roundsCompleted: 1, crewWins: 1 })
      }
      for (let step = 0; step < STEPS; step++) {
        const roll = random()
        // Joins need an empty seat; everything else mostly comes from someone seated.
        const joining = roll > 0.93 && roll <= 0.95
        const id = joining || conns.size === 0 || random() < 0.1 ? pick(IDS) : pick([...conns.keys()])
        const conn = conns.get(id)
        // Bias towards the host so games start and move on.
        const lead = { final_guess: room.state.accusedId, defence: room.state.defendantId }[room.state.phase as string] ?? room.state.hostId
        const actor = random() < 0.3 ? (conns.get(lead) ?? conn) : conn
        let move: Record<string, unknown> | string
        if (roll > 0.985) move = 'leave'
        else if (roll > 0.95) move = 'wait'
        else if (joining) move = 'join'
        else if (roll > 0.2) {
          // Mostly moves that fit the phase, so games really finish.
          // Tables pile on: most votes follow one already cast, so accusations actually happen.
          const cast = (Object.values(room.state.votes) as string[]).filter((v) => IDS.includes(v))
          const targetId = cast.length && random() < 0.7 ? pick(cast) : pick([...conns.keys()])
          // Saying your own word must be refused, or the leak check below fails.
          const ownWord = room.state.players[room.state.defendantId]?.isImposter
            ? room.state.imposterWord
            : room.state.word
          const vote = { type: 'CAST_VOTE', targetId, wager: pick([0, 1, 3, 99, -2, 1.5]) }
          move = pick<Record<string, unknown>>(
            {
              lobby: [
                { type: 'START_GAME' },
                { type: 'START_GAME' },
                { type: 'START_GAME' },
                { type: 'ADD_BOT' },
                { type: 'REMOVE_BOT', targetId: 'bot:0' },
              ],
              clue_write: [{ type: 'SUBMIT_CLUE', text: clueFor(room.state.mutator) }],
              clue_reveal: [{ type: 'CALL_VOTE' }, { type: 'CONTINUE_CLUE_REVEAL' }],
              discussion: [
                { type: 'SAY', phrase: 'suspect', targetId },
                { type: 'SAY', phrase: 'unsure' },
                { type: 'CALL_VOTE' },
              ],
              defence: [{ type: 'DEFEND', text: pick(['not me', '', ownWord]) }, vote],
              voting: [vote, vote, vote, vote, { type: 'CAST_VOTE', skip: true }, { type: 'CLEAR_VOTE' }],
              final_guess: [
                { type: 'SUBMIT_GUESS', text: 'nope' },
                { type: 'SUBMIT_GUESS', text: room.state.word.toUpperCase() },
              ],
              reveal: [{ type: 'NEXT_ROUND' }, { type: 'NEXT_ROUND' }, { type: 'RESPIN_WHEEL' }, { type: 'RATE_PAIR', rating: pick(['easy', 'good', 'hard', 'nope']) }],
            }[room.state.phase as string]!
          )
        } else {
          move = pick<Record<string, unknown>>([
            { type: 'SUBMIT_CLUE', text: pick(['thing', 'two words', '', 'x']) },
            { type: 'SUBMIT_CLUE', text: clueFor(room.state.mutator) },
            { type: 'SUBMIT_CLUE', text: clueFor(room.state.mutator) },
            { type: 'CAST_VOTE', targetId: pick(IDS) },
            { type: 'CAST_VOTE', targetId: pick(IDS) },
            { type: 'CAST_VOTE', skip: true },
            { type: 'CALL_VOTE' },
            { type: 'CONTINUE_CLUE_REVEAL' },
            { type: 'START_GAME' },
            { type: 'NEXT_ROUND' },
            { type: 'BUMP_SUSPICION', targetId: pick(IDS) },
            { type: 'SUBMIT_GUESS', text: 'nope' },
            { type: 'SET_READY', ready: random() < 0.5 },
            ...(random() < 0.3
              ? ['TRANSFER_HOST', 'KICK_PLAYER', 'MUTE_PLAYER'].map((type) => ({ type, targetId: pick(IDS) }))
              : []),
            { type: 'MOVE_SEAT' },
            { type: 'PREDICT', targetId: pick(IDS) },
            { type: 'CLEAR_VOTE' },
            ...(random() < 0.5 ? [{ type: 'PAUSE' }, { type: 'RESUME' }, { type: 'EXTEND_CLOCK' }] : []),
            { type: 'SET_WORD_PACK', packId: 'food' },
            ...(random() < 0.15 ? [{ type: 'END_GAME' }, { type: 'BACK_TO_LOBBY' }] : []),
            randomSettings(),
          ])
        }
        // People who came in mid-round mostly guess who it is.
        const watcher = actor && room.state.players[room.connToUser.get(actor.id)]?.isSpectator
        if (watcher && typeof move === 'object' && random() < 0.5) {
          move = { type: 'PREDICT', targetId: pick([...conns.keys()]) }
        }
        log.push(`${id} ${JSON.stringify(move)}`)
        if (move === 'leave') {
          if (conn) disconnect(room, conn)
          conns.delete(id)
        } else if (move === 'join') {
          if (!conn) conns.set(id, await join(room, id))
        } else if (move === 'wait') t.mock.timers.tick(pick([5_000, 25_000, 46_000, 100_000]))
        else if (actor && move.type === 'MOVE_SEAT') {
          // To a new device with a new id when one is free, else to a second tab.
          const from = room.connToUser.get(actor.id)
          const to = IDS.find((x) => !room.state.players[x]) ?? from
          const old = JSON.stringify(room.state.players[from])
          await send(room, actor, { type: 'GET_SEAT_CODE' })
          const { code: seatCode } = JSON.parse(actor.sent.at(-1)!)
          const device = connect(room)
          await send(room, device, { type: 'JOIN', userId: to, name: to, avatar: '', seatCode, seatKey: seatKeyFor(to) })
          assert.equal(room.connToUser.get(device.id), to)
          assert.equal(JSON.parse(old).isImposter, room.state.players[to].isImposter)
          // The old device stays connected for one more check: it must see nothing.
          conns.set(to, device)
          if (to !== from) conns.set(from, actor)
          reached.add('seat moved')
        } else if (actor) {
          if (move.type === 'START_GAME') {
            await send(room, actor, randomSettings())
            // Known words, so a leak is a plain text match.
            await send(room, actor, { type: 'SET_NEXT_WORDS', word: CREW, imposterWord: IMPOSTER })
          }
          await send(room, actor, move)
        }
        checkRoom(room)
        for (const [id, c] of [...conns]) {
          checkView(room, c, seen.get(c) ?? 0)
          seen.set(c, c.sent.length)
          // Off the table: removed by the host, or playing on another device.
          if (!room.connToUser.has(c.id)) {
            disconnect(room, c)
            conns.delete(id)
          }
        }
        reached.add(room.state.phase)
        if (room.state.phase === 'reveal' && room.state.twist) reached.add(room.state.twist)
        if (room.state.phase === 'clue_reveal' && room.state.mutator) {
          reached.add(`mutator:${room.state.mutator.kind}`)
          for (const clue of Object.values(room.state.revealedClues) as string[]) {
            if (clue) assert.ok('ok' in validateClueText(clue, false, room.state.mutator), clue)
          }
        }
        if (room.state.matchWinners.length) reached.add('match won')
        if (room.state.wheelNow) reached.add(`wheel:${room.state.wheelNow}`)
        if (room.state.defenceText) reached.add('defence spoken')
        if (room.state.voteTied) reached.add('tied vote')
        if (room.state.phrases.length) reached.add('phrase')
        if (room.state.pausedAt !== null) {
          reached.add('paused')
          assert.ok(room.pauseTimer, 'a pause always ends')
        } else {
          // A phase with a clock always has something that will end it.
          const running = { clue_write: room.clueTimer, voting: room.voteEndTimer, discussion: room.voteEndTimer, defence: room.voteEndTimer, final_guess: room.guessTimer }[room.state.phase as string]
          assert.notEqual(running, null, `${room.state.phase} has a running clock`)
        }
        for (const p of Object.values(room.state.players) as { id: string; isBot?: boolean; awayUntil?: number }[]) {
          if (p.isBot) continue
          const here = [...room.connToUser.values()].includes(p.id)
          assert.equal(p.awayUntil === undefined, here, 'away exactly while disconnected')
        }
        if (Object.keys(room.state.seers).length) reached.add('prediction scored')
        for (const [seer, target] of Object.entries(room.predictions as Record<string, string>)) {
          assert.ok(room.state.players[seer] && room.state.players[target], 'picks point at people here')
        }
        for (const p of Object.values(room.state.roundPoints) as { wager?: number }[]) {
          if (p.wager) reached.add(p.wager > 0 ? 'stake won' : 'stake lost')
        }
        if (room.state.phase !== 'lobby') reached.add(`imposters:${room.state.imposterCount}`)
        if (room.state.phase === 'reveal') reached.add(`reveal:${room.state.revealReason}`)
      }
      // Whatever happened, the table can always leave and start fresh.
      for (const c of conns.values()) disconnect(room, c)
      t.mock.timers.tick(45_000)
      assert.equal(room.state.phase, 'lobby')
      assert.deepEqual(room.state.players, {})
    } catch (err) {
      throw new Error(`seed ${seed} failed after:\n${log.slice(-12).join('\n')}`, { cause: err })
    }
  }
  if (!ONLY) {
    // Guard against a test that quietly stops reaching the interesting states.
    for (const state of [
      'clue_write',
      'clue_reveal',
      'voting',
      'final_guess',
      'prediction scored',
      'paused',
      'reveal:caught_imposter',
      'reveal:imposter_stole',
      'reveal:wrong_accusation',
      'reveal:imposter_left',
      'reveal:too_few_players',
      'imposters:1',
      'imposters:2',
      'no_imposter',
      'all_imposters',
      'reveal:jester_won',
      'mutator:banned_letter',
      'mutator:starts_with',
      'mutator:rhyme',
      'mutator:emoji',
      'match won',
      ...WHEEL_IDS.map((id) => `wheel:${id}`),
      'discussion',
      'defence',
      'defence spoken',
      'tied vote',
      'phrase',
      'seat moved',
      'stake won',
      'stake lost',
    ]) {
      assert.ok(reached.has(state), `random play never reached ${state}`)
    }
  }
})
