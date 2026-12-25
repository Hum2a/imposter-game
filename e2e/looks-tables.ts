/**
 * Prints one fixed table per phase, as the host sees it, made by the real game server code with
 * the dice and the clock held still. looks.spec.ts runs this in its own process and shows the
 * result to the page, so its pictures follow the game without needing a server.
 */
import { join, makeRoom, send, startWithWords, submitAllClues, type FakeConnection } from '../tests/helpers/room-harness.ts'
// The table log prints as it goes, and only the tables may reach the test.
console.log = () => {}

export {}
const NOW = Number(process.argv[2])
Date.now = () => NOW
let seed = 7
Math.random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

const PEOPLE = [
  ['mock-user', 'Local dev'],
  ['p1', 'Priya'],
  ['p2', 'Tom'],
  ['p3', 'Marguerite'],
  ['p4', 'Zed'],
] as const
const CLUES: Record<string, string> = { 'mock-user': 'crunchy', p1: 'orchard', p2: 'cider', p3: 'marmalade', p4: 'red' }

const room = makeRoom()
const conns = new Map<string, FakeConnection>()
for (const [id, name] of PEOPLE) conns.set(id, await join(room, id, name))
const host = conns.get('mock-user')!
const tables: Record<string, unknown> = {}
const take = (name: string, phase: string) => {
  const state = host.lastState()
  if (state.phase !== phase) throw new Error(`${name}: expected ${phase}, the table is at ${state.phase}`)
  tables[name] = state
}

take('lobby', 'lobby')
const { imposterId } = await startWithWords(room, conns, 'apple', 'orange')
take('clue', 'clue_write')
await submitAllClues(room, conns, (id) => CLUES[id]!)
take('clues', 'clue_reveal')
await send(room, host, { type: 'CALL_VOTE' })
take('vote', 'voting')
for (const [id, conn] of conns) {
  const target = id === imposterId ? PEOPLE.find(([other]) => other !== id)![0] : imposterId
  await send(room, conn, { type: 'CAST_VOTE', targetId: target })
}
take('result', 'reveal')

process.stdout.write(JSON.stringify(tables), () => process.exit(0))
