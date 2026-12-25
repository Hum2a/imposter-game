/**
 * Every message a browser may send: what it must look like and who may send it. `room.ts` looks here
 * first, so a handler only has to check the moment (the phase, the target). A new message goes in this
 * table, or it is refused. `tests/authorization.test.ts` tries each one from each kind of person.
 */

/** Seated: anybody at the table. Player: dealt into the round. Watcher: at the table, not in the round. */
export type Who = 'anyone' | 'seated' | 'player' | 'watcher' | 'host'

type Check = (value: unknown) => boolean
type Fields = Record<string, Check>

const text = (max: number): Check => (v) => typeof v === 'string' && v.length <= max
const number: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const flag: Check = (v) => typeof v === 'boolean'
const maybe = (check: Check): Check => (v) => v === undefined || check(v)

/** Ids become keys of plain objects, where "constructor" and "__proto__" already mean something. */
export const isPlainId = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0 && !(v.trim().slice(0, 64) in Object.prototype)
const id: Check = (v) => isPlainId(v) && v.length <= 200

const none: Fields = {}
const about: Fields = { targetId: id }
/** Long enough for anything a browser sends; the handlers cut to size or explain what is too long. */
const TYPED = 2000

const SETTINGS: Fields = {
  writeSeconds: maybe(number),
  maxClueRounds: maybe(number),
  voteSeconds: maybe(number),
  matchTarget: maybe(number),
  seriesRounds: maybe(number),
  discussionSeconds: maybe(number),
  wordLevel: maybe(text(40)),
}

export const MESSAGES: Record<string, { who: Who; fields: Fields }> = {
  JOIN: {
    who: 'anyone',
    fields: {
      userId: id,
      name: text(TYPED),
      avatar: maybe(text(TYPED)),
      accessToken: maybe(text(4000)),
      partyJwt: maybe(text(4000)),
      seatKey: maybe(text(200)),
      seatCode: maybe(text(200)),
      // A strange number is answered with "please reload", which says more than silence.
    },
  },

  ACTIVE: { who: 'seated', fields: none },
  SET_READY: { who: 'seated', fields: { ready: flag } },
  REACT: { who: 'seated', fields: { reaction: text(40) } },
  GET_SEAT_CODE: { who: 'seated', fields: none },
  REPORT_PLAYER: { who: 'seated', fields: { targetId: id, reason: text(40) } },
  SHARE_REPLAY: { who: 'seated', fields: none },
  UNSHARE_REPLAY: { who: 'seated', fields: none },

  PREDICT: { who: 'watcher', fields: about },

  SUBMIT_CLUE: { who: 'player', fields: { text: text(TYPED) } },
  BUMP_SUSPICION: { who: 'player', fields: about },
  REDUCE_SUSPICION: { who: 'player', fields: about },
  CALL_VOTE: { who: 'player', fields: none },
  SAY: { who: 'player', fields: { phrase: text(40), targetId: maybe(id) } },
  CAST_VOTE: { who: 'player', fields: { skip: maybe(flag), targetId: maybe(id), wager: maybe(number) } },
  CLEAR_VOTE: { who: 'player', fields: none },
  DEFEND: { who: 'player', fields: { text: text(TYPED) } },
  SUBMIT_GUESS: { who: 'player', fields: { text: text(TYPED) } },
  RATE_PAIR: { who: 'player', fields: { rating: text(40) } },

  START_GAME: { who: 'host', fields: none },
  PAUSE: { who: 'host', fields: none },
  RESUME: { who: 'host', fields: none },
  EXTEND_CLOCK: { who: 'host', fields: none },
  CONTINUE_CLUE_REVEAL: { who: 'host', fields: none },
  NEXT_ROUND: { who: 'host', fields: none },
  BACK_TO_LOBBY: { who: 'host', fields: none },
  END_GAME: { who: 'host', fields: none },
  RESPIN_WHEEL: { who: 'host', fields: none },
  SET_PUBLIC_TABLE: { who: 'host', fields: { on: flag, language: maybe(text(20)) } },
  SET_INVITE_PREVIEW: { who: 'host', fields: { on: flag } },
  SET_NEXT_WORDS: {
    who: 'host',
    fields: { word: text(TYPED), imposterWord: text(TYPED), category: maybe(text(TYPED)) },
  },
  CLEAR_NEXT_WORDS: { who: 'host', fields: none },
  SET_WORD_PACK: { who: 'host', fields: { packId: text(200) } },
  ROLL_PACK_PAIR: { who: 'host', fields: none },
  SET_GAME_SETTINGS: { who: 'host', fields: SETTINGS },
  ADD_BOT: { who: 'host', fields: none },
  REMOVE_BOT: { who: 'host', fields: about },
  TRANSFER_HOST: { who: 'host', fields: about },
  KICK_PLAYER: { who: 'host', fields: about },
  BAN_PLAYER: { who: 'host', fields: about },
  MUTE_PLAYER: { who: 'host', fields: about },
}

export type Message = { type: string; [field: string]: unknown }

/** The message, or null when it is not one of ours or a field is the wrong kind of thing. */
export function readMessage(raw: string): Message | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const message = value as Message
  if (typeof message.type !== 'string' || !Object.hasOwn(MESSAGES, message.type)) return null
  const { fields } = MESSAGES[message.type]!
  // hasOwn: a "__proto__" in the JSON must not supply fields from behind.
  const ok = Object.entries(fields).every(([key, check]) => check(Object.hasOwn(message, key) ? message[key] : undefined))
  return ok ? message : null
}

export function mayDo(type: string, person: { isSpectator: boolean } | undefined, isHost: boolean): boolean {
  const who = MESSAGES[type]?.who
  if (who === 'anyone') return true
  if (!who || !person) return false
  if (who === 'host') return isHost
  if (who === 'player') return !person.isSpectator
  if (who === 'watcher') return person.isSpectator
  return true
}
