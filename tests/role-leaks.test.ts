import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  connect,
  disconnect,
  join,
  joinAll,
  makeRoom,
  restartRoom,
  seatKeyFor,
  send,
  type FakeConnection,
  type Room,
} from './helpers/room-harness.ts'

/**
 * The same round is played twice with only the secret changed. Whoever is not told that secret must
 * get exactly the same bytes both times, so no field, order, count or timing can give it away.
 */
const IDS = ['ada', 'bob', 'cat', 'dan', 'eve', 'fay']
const CREW = 'crewsecret'
const IMPOSTER = 'impsecret'

/** A different clue from everyone, every time. */
const clueOf = (id: string, cycle: number) => `clue${'xyz'[cycle]}${'abcdef'[IDS.indexOf(id)]}`

type Secret = {
  imposters: string[]
  roles?: Record<string, string>
  innocentId?: string
  twist?: string
  category?: string
  /** Whom eve votes for. */
  eveVotes?: string
}
type Heard = Record<string, string[]>

function fixedRandom(t: TestContext) {
  let a = 7
  t.mock.method(Math, 'random', () => {
    a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff
    return a / 0x80000000
  })
}

/** Everything each person at (or near) the table was sent, up to the result. */
async function play(t: TestContext, secret: Secret, settings: object, accused?: string): Promise<Heard> {
  t.mock.timers.reset()
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_000_000 })
  fixedRandom(t)
  const storage = new Map<string, string>()
  let room: Room = makeRoom({}, storage)
  // Random per table, and these tables are compared with each other.
  Object.assign(room.log, { trace: 'reference', renew() {} })
  let conns = await joinAll(room, IDS)
  const heard: Heard = {}
  const phases = new Set<string>()
  const note = (who: string, conn: FakeConnection) => {
    ;(heard[who] ??= []).push(...conn.sent.splice(0))
  }
  const everyone = () => {
    phases.add(room.state.phase)
    for (const [id, conn] of conns) note(id, conn)
  }
  const does = async (id: string, message: Record<string, unknown>) => {
    await send(room, conns.get(id)!, message)
    everyone()
  }

  await send(room, conns.get('ada')!, {
    type: 'SET_GAME_SETTINGS',
    strictTurnOrder: true,
    discussionSeconds: 30,
    defence: true,
    finalGuess: true,
    clueMutators: false,
    ...settings,
  })
  await send(room, conns.get('ada')!, {
    type: 'SET_NEXT_WORDS',
    word: CREW,
    imposterWord: IMPOSTER,
  })
  await send(room, conns.get('ada')!, { type: 'START_GAME' })
  // Deal again by hand, then forget what the real deal sent.
  for (const p of Object.values(room.state.players) as Record<string, unknown>[]) {
    p.isImposter = secret.imposters.includes(p.id as string)
    p.role = secret.roles?.[p.id as string] ?? null
  }
  Object.assign(room.state, { innocentId: secret.innocentId ?? null, twist: secret.twist ?? null, category: secret.category ?? null })
  for (const conn of conns.values()) conn.sent.length = 0
  room.broadcast()
  everyone()

  /** Someone who never joined, a late arrival, a dropped player coming back, and a second tab. */
  const comeAndGo = async () => {
    const stranger = connect(room)
    note('stranger', stranger)
    disconnect(room, stranger)
    if (!conns.has('zoe')) conns.set('zoe', await join(room, 'zoe'))
    disconnect(room, conns.get('dan')!)
    everyone()
    conns.set('dan', await join(room, 'dan'))
    const tab = connect(room)
    await send(room, tab, { type: 'JOIN', userId: 'dan', name: 'dan', avatar: '', seatKey: seatKeyFor('dan') })
    note('dan', tab)
    disconnect(room, tab)
    const preview = room.onRequest(new Request('http://x/parties/main/r')) as Response
    ;(heard.preview ??= []).push(await preview.text())
    everyone()
  }
  const giveClues = async () => {
    for (let i = 0; i < IDS.length; i++) {
      if (i === 2) await comeAndGo()
      const id = room.state.currentTurnId ?? IDS[i]!
      await does(id, { type: 'SUBMIT_CLUE', text: clueOf(id, room.state.clueCycle) })
    }
  }

  await giveClues()
  assert.equal(room.state.phase, 'clue_reveal')
  await comeAndGo()
  await does('ada', { type: 'CONTINUE_CLUE_REVEAL' })
  await giveClues()

  // The server is replaced mid-round, as in a deploy.
  t.mock.timers.tick(1_000)
  room = await restartRoom(new Map(storage))
  conns = new Map()
  for (const id of [...IDS, 'zoe']) conns.set(id, await join(room, id))
  everyone()

  await does('ada', { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'discussion')
  await comeAndGo()
  await does('dan', { type: 'SAY', phrase: 'suspect', targetId: 'eve' })
  await does('dan', { type: 'BUMP_SUSPICION', targetId: 'eve' })
  await does('zoe', { type: 'PREDICT', targetId: 'eve' })
  await does('ada', { type: 'PAUSE' })
  await does('ada', { type: 'RESUME' })
  await does('ada', { type: 'CALL_VOTE' })
  assert.equal(room.state.phase, 'voting')
  await comeAndGo()
  const target = accused ?? 'bob'
  const other = IDS.find((id) => id !== target)!
  for (const id of IDS) {
    const choice = id === 'eve' && secret.eveVotes ? secret.eveVotes : id === target ? other : target
    await does(id, { type: 'CAST_VOTE', targetId: choice })
  }
  assert.equal(room.state.phase, 'defence')
  await comeAndGo()
  if (accused) {
    await does(accused, { type: 'DEFEND', text: 'not me' })
    for (let i = 0; i < 20 && room.state.phase === 'defence'; i++) {
      t.mock.timers.tick(5_000)
      everyone()
    }
    assert.equal(room.state.phase, 'final_guess')
    await comeAndGo()
  }
  for (const conn of conns.values()) disconnect(room, conn)
  t.mock.timers.tick(60_000)

  for (const phase of ['clue_write', 'clue_reveal', 'discussion', 'voting', 'defence', ...(accused ? ['final_guess'] : [])]) {
    assert.ok(phases.has(phase), `never reached ${phase}`)
  }
  return heard
}

/** Points at the first message that differs, so a failure names the field. */
function assertSame(a: Heard, b: Heard, who: string) {
  assert.ok(a[who]?.length, `${who} heard something`)
  assert.equal(a[who]!.length, b[who]!.length, `${who} got a different number of messages`)
  a[who]!.forEach((line, i) => {
    if (line !== b[who]![i]) assert.deepEqual(JSON.parse(line), JSON.parse(b[who]![i]!), `${who} can tell, message ${i}`)
  })
}

const WATCHERS = ['stranger', 'zoe', 'preview']

test('nobody can tell which other player is the imposter', async (t) => {
  const a = await play(t, { imposters: ['bob'] }, {})
  const b = await play(t, { imposters: ['cat'] }, {})
  for (const who of ['ada', 'dan', 'eve', 'fay', ...WATCHERS]) assertSame(a, b, who)
  // The check itself works: the two who changed sides do hear something else.
  assert.notDeepEqual(a.bob, b.bob)
})

test('nor in category-only rounds, where only imposters get the category', async (t) => {
  const a = await play(t, { imposters: ['bob'], category: 'food' }, { categoryOnly: true })
  const b = await play(t, { imposters: ['cat'], category: 'food' }, { categoryOnly: true })
  for (const who of ['ada', 'dan', 'eve', 'fay', ...WATCHERS]) assertSame(a, b, who)
  // Nor may the category turn up with someone who should not have it.
  const none = await play(t, { imposters: ['bob'] }, { categoryOnly: true })
  for (const who of ['ada', 'dan', 'eve', 'fay', ...WATCHERS]) assertSame(a, none, who)
  assert.notDeepEqual(a.bob, none.bob)
})

test('a ballot is secret until the result', async (t) => {
  const a = await play(t, { imposters: ['bob'], eveVotes: 'cat' }, { wagers: true })
  const b = await play(t, { imposters: ['bob'], eveVotes: 'fay' }, { wagers: true })
  for (const who of ['ada', 'bob', 'cat', 'dan', 'fay', ...WATCHERS]) assertSame(a, b, who)
  assert.notDeepEqual(a.eve, b.eve)
})

test('two imposters are not told about each other, and a caught one gives nobody away', async (t) => {
  const a = await play(t, { imposters: ['bob', 'cat'] }, { twoImposters: true }, 'bob')
  const b = await play(t, { imposters: ['bob', 'eve'] }, { twoImposters: true }, 'bob')
  for (const who of ['ada', 'bob', 'dan', 'fay', ...WATCHERS]) assertSame(a, b, who)
})

test('special roles are known only to their owner', async (t) => {
  const a = await play(t, { imposters: ['bob'], roles: { dan: 'detective', eve: 'jester' }, innocentId: 'ada' }, {})
  const b = await play(t, { imposters: ['bob'], roles: { cat: 'detective', eve: 'jester' }, innocentId: 'fay' }, {})
  for (const who of ['ada', 'bob', 'eve', 'fay', ...WATCHERS]) assertSame(a, b, who)
  const c = await play(t, { imposters: ['bob'], roles: { eve: 'decoy' } }, {})
  const d = await play(t, { imposters: ['bob'], roles: { fay: 'jester' } }, {})
  for (const who of ['ada', 'bob', 'cat', 'dan', ...WATCHERS]) assertSame(c, d, who)
})

test('a chaos round looks like any other from where you sit', async (t) => {
  const normal = await play(t, { imposters: ['bob'] }, { chaosRounds: true })
  const nobody = await play(t, { imposters: [], twist: 'no_imposter' }, { chaosRounds: true })
  const all = await play(t, { imposters: IDS, twist: 'all_imposters' }, { chaosRounds: true })
  for (const who of ['ada', 'cat', 'dan', ...WATCHERS]) assertSame(normal, nobody, who)
  for (const who of ['bob', ...WATCHERS]) assertSame(normal, all, who)
})

test('the words and the category reach only the people they are for', async (t) => {
  const heard = await play(t, { imposters: ['bob'] }, {})
  for (const [who, lines] of Object.entries(heard)) {
    const all = lines.join('\n')
    assert.equal(all.includes(IMPOSTER), who === 'bob', `imposter word, ${who}`)
    assert.equal(all.includes(CREW), IDS.includes(who) && who !== 'bob', `crew word, ${who}`)
  }
})

test('a clue stays with its writer until the whole table is read out', async (t) => {
  const heard = await play(t, { imposters: ['bob'] }, {})
  let looked = 0
  for (const [who, lines] of Object.entries(heard)) {
    if (who === 'preview') continue
    for (const line of lines) {
      const { phase, clueCycle } = JSON.parse(line)
      if (phase !== 'clue_write') continue
      looked += 1
      for (const id of IDS) if (id !== who) assert.ok(!line.includes(clueOf(id, clueCycle)), `${who} saw ${id}'s clue early`)
    }
  }
  assert.ok(looked > 50)
})

/**
 * Every field a player can be sent before the result. The server sends its whole state unless a field
 * is taken out, so a new one lands here first: decide whether it says anything about a role or a word,
 * hide it in `serializeForViewer` if it does, then add it.
 */
const KNOWN = {
  state: `
    phase players hostId word imposterWord category votes round winner clueEndsAt stats
    hasCustomNextRound wordPackId gameSettings clueCycle revealedClues suspicion pointing revealReason
    voteSession voteEndsAt turnOrder currentTurnId departedName imposterCount twist mutator scores
    roundPoints wagers talkEndsAt speakingOrder phrases defendantId defenceText voteTied pairPackId
    pairRatings wheelNext wheelNow ownSettings matchWinners roundsScored tally lastMatch innocentId
    accusedId guessEndsAt finalGuess modLog pausedAt pauseEndsAt pauseUsedMs extendedIn gone nextPackId
    invitePreview publicTable replayLink seers viewerId protocol trace canExtend canPause earlierClues cluesSubmitted
    myClue clueStrictWord myPrediction
  `.trim().split(/\s+/),
  player: `
    id name avatar isImposter hasVoted votedFor eliminated role isBot isSpectator ready muted awayUntil
  `.trim().split(/\s+/),
}

test('a new field cannot reach players without being looked at', async (t) => {
  const heard = await play(t, { imposters: ['bob', 'cat'], roles: { dan: 'detective' }, innocentId: 'ada' }, { twoImposters: true }, 'bob')
  const state = new Set<string>()
  const player = new Set<string>()
  for (const [who, lines] of Object.entries(heard)) {
    if (who === 'preview') continue
    for (const line of lines) {
      const message = JSON.parse(line)
      if (typeof message.phase !== 'string') continue
      Object.keys(message).forEach((k) => state.add(k))
      for (const p of Object.values(message.players) as object[]) Object.keys(p).forEach((k) => player.add(k))
    }
  }
  assert.deepEqual([...state].filter((k) => !KNOWN.state.includes(k)), [], 'new state field')
  assert.deepEqual([...player].filter((k) => !KNOWN.player.includes(k)), [], 'new player field')
})
