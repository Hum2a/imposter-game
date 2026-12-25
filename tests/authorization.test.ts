import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { connect, join, joinAll, makeRoom, makeStillRoom, send, startWithWords, type FakeConnection, type Room } from './helpers/room-harness.ts'
import { MESSAGES } from '../server/src/messages.ts'

/** Written out by hand, so a slip in the server's own table shows up here. */
const HOST = 'START_GAME PAUSE RESUME EXTEND_CLOCK CONTINUE_CLUE_REVEAL NEXT_ROUND BACK_TO_LOBBY END_GAME RESPIN_WHEEL SET_PUBLIC_TABLE SET_INVITE_PREVIEW SET_NEXT_WORDS CLEAR_NEXT_WORDS SET_WORD_PACK ROLL_PACK_PAIR SET_GAME_SETTINGS ADD_BOT REMOVE_BOT TRANSFER_HOST KICK_PLAYER BAN_PLAYER MUTE_PLAYER'.split(' ')
const PLAYER = 'SUBMIT_CLUE BUMP_SUSPICION REDUCE_SUSPICION CALL_VOTE SAY CAST_VOTE CLEAR_VOTE DEFEND SUBMIT_GUESS RATE_PAIR'.split(' ')
const WATCHER = ['PREDICT']
const SEATED = 'ACTIVE SET_READY REACT GET_SEAT_CODE REPORT_PLAYER SHARE_REPLAY UNSHARE_REPLAY'.split(' ')
const ALL = [...HOST, ...PLAYER, ...WATCHER, ...SEATED]

const MAY: Record<string, string[]> = {
  stranger: [],
  banned: [],
  watcher: [...SEATED, ...WATCHER],
  player: [...SEATED, ...PLAYER],
  host: [...SEATED, ...PLAYER, ...HOST],
  'host who watches': [...SEATED, ...WATCHER, ...HOST],
}

/** Something every handler accepts the look of. */
const BODY = { targetId: 'bob', text: 'crispy', on: true, ready: true, reaction: 'laugh', reason: 'names', phrase: 'hmm', rating: 'good', word: 'tea', imposterWord: 'coffee', packId: 'default', writeSeconds: 40 }

async function table(): Promise<{ room: Room; people: Record<string, FakeConnection> }> {
  const room = makeStillRoom()
  const conns = await joinAll(room, ['ada', 'bob', 'cat', 'dan', 'eve'])
  await startWithWords(room, conns)
  // Banning the imposter would end the round.
  for (const p of Object.values(room.state.players) as { id: string; isImposter: boolean }[]) p.isImposter = p.id === 'dan'
  await send(room, conns.get('ada')!, { type: 'BAN_PLAYER', targetId: 'eve' })
  const watcher = await join(room, 'wes')
  return { room, people: { stranger: connect(room), banned: conns.get('eve')!, watcher, player: conns.get('cat')!, host: conns.get('ada')! } }
}

/** Runs one message and says whether the door let it through. */
async function tries(room: Room, conn: FakeConnection, type: string): Promise<boolean> {
  const denied: string[] = []
  const { warn, log } = console
  console.warn = (line: string) => void denied.push(line)
  console.log = () => {}
  try {
    await send(room, conn, { type, ...BODY })
  } finally {
    Object.assign(console, { warn, log })
  }
  return !denied.some((line) => line.includes('"denied"') && line.includes(`"${type}"`))
}

test('every message the server handles is in the table, and in this test', () => {
  const room = readFileSync(new URL('../server/src/room.ts', import.meta.url), 'utf8')
  const body = room.slice(room.indexOf('switch (msg.type) {'), room.indexOf('private predict('))
  const handled = [...body.matchAll(/^\s{6}case '([A-Z_]+)':/gm)].map((m) => m[1]!)
  assert.deepEqual([...new Set(handled)].sort(), Object.keys(MESSAGES).sort())
  assert.deepEqual(['JOIN', ...ALL].sort(), Object.keys(MESSAGES).sort())
})

for (const [role, allowed] of Object.entries(MAY)) {
  test(`a ${role} may do ${allowed.length} of ${ALL.length} things, and the rest change nothing`, async () => {
    for (const type of ALL) {
      const { room, people } = await table()
      if (role === 'host who watches') room.state.hostId = 'wes'
      const conn = people[role] ?? people.watcher!
      const before = JSON.stringify(room.state)
      const answered = conn.sent.length
      assert.equal(await tries(room, conn, type), allowed.includes(type), `${role}: ${type}`)
      if (!allowed.includes(type)) {
        assert.equal(JSON.stringify(room.state), before, `${role}: ${type} left the table alone`)
        assert.equal(conn.sent.length, answered, `${role}: ${type} got no answer`)
      }
      clearInterval(room.clueResync)
    }
  })
}

test('somebody trying every door fills five lines, not the log', async () => {
  const { room, people } = await table()
  const lines: string[] = []
  const { warn } = console
  console.warn = (line: string) => void lines.push(line)
  try {
    for (const type of HOST) await send(room, people.player!, { type, ...BODY })
  } finally {
    console.warn = warn
  }
  clearInterval(room.clueResync)
  assert.equal(lines.length, 5)
  assert.deepEqual(JSON.parse(lines[0]!), { event: 'denied', level: 'warn', table: room.log.trace, type: 'START_GAME', phase: 'clue_write' })
})

test('two joins at once on one connection give one seat, and leaving while a pass is checked gives none', async () => {
  const realFetch = globalThis.fetch
  const people: Record<string, string> = { t1: 'ada', t2: 'bob' }
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    await new Promise((r) => setTimeout(r, 5))
    return Response.json({ application: { id: 'app' }, user: { id: people[new Headers(init.headers).get('Authorization')!.slice(7)] } })
  }) as typeof fetch
  try {
    const room = makeRoom({ JOIN_VERIFY: 'true', DISCORD_CLIENT_ID: 'app' })
    const conn = connect(room)
    const ask = (c: FakeConnection, userId: string, accessToken: string) => send(room, c, { type: 'JOIN', userId, name: userId, accessToken })
    await Promise.all([ask(conn, 'ada', 't1'), ask(conn, 'bob', 't2')])
    assert.deepEqual(Object.keys(room.state.players), ['ada'])

    const gone = connect(room)
    const asking = ask(gone, 'bob', 't2')
    gone.close()
    await asking
    assert.deepEqual(Object.keys(room.state.players), ['ada'])
  } finally {
    globalThis.fetch = realFetch
  }
})
