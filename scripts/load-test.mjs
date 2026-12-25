/**
 * Many tables at once, on this computer: starts its own party worker with throwaway storage,
 * fills the tables all at the same moment, and plays one round at each.
 *
 *   node scripts/load-test.mjs [rooms=120] [players=6]
 *   node scripts/load-test.mjs storm [people=300]     everybody at the door of one table
 *
 * Half the tables let the clue clock run out, to measure how late the server is.
 * It never touches the live game, which would refuse this many visitors from one address.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'

const STORM = process.argv[2] === 'storm'
const ROOMS = STORM ? 1 : Number(process.argv[2] ?? 120)
const PLAYERS = Number(process.argv[3] ?? (STORM ? 300 : 6))
const PORT = 1996
const WRITE_SECONDS = 15
const store = mkdtempSync(path.join(tmpdir(), 'imposter-load-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const now = () => performance.now()

const portOpen = () =>
  new Promise((resolve) => {
    const s = net.connect(PORT, '127.0.0.1')
    s.once('connect', () => (s.destroy(), resolve(true)))
    s.once('error', () => resolve(false))
  })

if (await portOpen()) throw new Error(`port ${PORT} is already in use`)
const worker = spawn(
  process.execPath,
  ['node_modules/wrangler/bin/wrangler.js', 'dev', '-c', 'wrangler.party.toml',
    '--port', String(PORT), '--ip', '127.0.0.1', '--inspector-port', '0', '--persist-to', store],
  { stdio: 'ignore', detached: process.platform !== 'win32' }
)
async function stopWorker() {
  if (process.platform === 'win32') {
    await new Promise((r) => spawn('taskkill', ['/pid', String(worker.pid), '/T', '/F'], { stdio: 'ignore' }).once('exit', r))
  } else {
    process.kill(-worker.pid, 'SIGKILL')
  }
  for (let i = 0; i < 40 && (await portOpen()); i++) await sleep(250)
}

const samples = { join: [], relay: [], late: [] }
const totals = { sent: 0, received: 0, bytes: 0, changes: 0, closed: 0 }

class Seat {
  state = null
  waiting = []
  constructor(room, id) {
    this.id = id
    this.born = now()
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/parties/main/${room}`)
    this.ws.onopen = () => this.send({ type: 'JOIN', userId: id, name: id, avatar: '', seatKey: `load-test-seat-key-${room}-${id}` })
    this.ws.onclose = () => (totals.closed += 1)
    this.ws.onmessage = (e) => {
      totals.received += 1
      totals.bytes += e.data.length
      const m = JSON.parse(e.data)
      if (!m.phase) return
      if (this.id === 'p0') totals.changes += 1
      this.state = m
      this.waiting = this.waiting.filter((w) => !w(m))
    }
  }
  send(m) {
    totals.sent += 1
    this.ws.send(JSON.stringify(m))
  }
  until(label, ok, ms = 60_000) {
    if (this.state && ok(this.state)) return Promise.resolve(this.state)
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timed out: ${label}`)), ms)
      this.waiting.push((s) => {
        if (!ok(s)) return false
        clearTimeout(timer)
        resolve(s)
        return true
      })
    })
  }
}

async function playRoom(n) {
  const room = `lobby-LOAD${String(n).padStart(4, '0')}`
  const seats = Array.from({ length: PLAYERS }, (_, i) => new Seat(room, `p${i}`))
  await Promise.all(seats.map(async (s) => {
    await s.until('seated', (g) => g.viewerId === s.id)
    samples.join.push(now() - s.born)
  }))
  await Promise.all(seats.map((s) => s.until('everybody', (g) => Object.keys(g.players).length === PLAYERS)))
  const host = seats.find((s) => s.state.hostId === s.id)
  host.send({ type: 'SET_GAME_SETTINGS', writeSeconds: WRITE_SECONDS, finalGuess: false })
  const pressed = now()
  host.send({ type: 'START_GAME' })
  await Promise.all(seats.map(async (s) => {
    await s.until('writing', (g) => g.phase === 'clue_write')
    samples.relay.push(now() - pressed)
  }))
  if (n % 2 === 0) {
    const due = host.state.clueEndsAt
    await host.until('time up', (g) => g.phase !== 'clue_write')
    samples.late.push(Date.now() - due)
  } else {
    seats.forEach((s, i) => s.send({ type: 'SUBMIT_CLUE', text: `clue${'abcdefghijkl'[i]}` }))
    await host.until('clues shown', (g) => g.phase !== 'clue_write')
  }
  host.send({ type: 'CALL_VOTE' })
  await Promise.all(seats.map((s) => s.until('voting', (g) => g.phase === 'voting')))
  seats.forEach((s) => s.send({ type: 'CAST_VOTE', targetId: s.id === 'p1' ? 'p0' : 'p1' }))
  await Promise.all(seats.map((s) => s.until('result', (g) => g.phase === 'reveal' && g.winner)))
  return { seats }
}

/** Everybody arrives at one table in the same instant. The table must fill, turn the rest away, and still play. */
async function storm() {
  const crowd = Array.from({ length: PLAYERS }, (_, i) => new Seat('lobby-STORM', `p${i}`))
  await Promise.all(crowd.map((s) => new Promise((resolve) => {
    s.ws.addEventListener('close', () => resolve())
    void s.until('seated', (g) => g.viewerId === s.id).then(() => (samples.join.push(now() - s.born), resolve()), resolve)
  })))
  const settled = Math.round(now() - Math.min(...crowd.map((s) => s.born)))
  const inside = crowd.filter((s) => s.ws.readyState === WebSocket.OPEN)
  console.log(`${PLAYERS} people at one door: ${inside.length} seated, ${PLAYERS - inside.length} turned away, settled after ${settled} ms`)
  console.log(`Sit down:        ${spread(samples.join)}`)
  const host = inside.find((s) => s.state.hostId === s.id)
  const pressed = now()
  host.send({ type: 'START_GAME' })
  await Promise.all(inside.map((s) => s.until('writing', (g) => g.phase === 'clue_write')))
  console.log(`Start → screens: ${Math.round(now() - pressed)} ms`)
  crowd.forEach((s) => s.ws.close())
  return Object.keys(host.state.players).length === inside.length
}

const spread = (list) => {
  const s = [...list].sort((a, b) => a - b)
  const at = (q) => Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0)
  return `middle ${at(0.5)} ms, slowest 1 in 20 ${at(0.95)} ms, worst ${at(1)} ms (${s.length})`
}

let failed = false
try {
  for (let i = 0; i < 160 && !(await portOpen()); i++) await sleep(250)
  await fetch(`http://127.0.0.1:${PORT}/tables`)
  if (STORM) {
    failed = !(await storm())
  } else {
  const began = now()
  const played = await Promise.allSettled(Array.from({ length: ROOMS }, (_, n) => playRoom(n)))
  const bad = played.filter((p) => p.status === 'rejected')
  failed = bad.length > 0 || totals.closed > 0
  console.log(`${ROOMS} tables of ${PLAYERS}, ${ROOMS * PLAYERS} connections at once, ${((now() - began) / 1000).toFixed(1)} s`)
  console.log(`Tables that failed: ${bad.length}${bad[0] ? ` (${bad[0].reason.message})` : ''}. Dropped connections: ${totals.closed}`)
  console.log(`Sit down:        ${spread(samples.join)}`)
  console.log(`Start → screens: ${spread(samples.relay)}`)
  console.log(`Clock runs late: ${spread(samples.late)}`)
  console.log(`Per table: ${Math.round(totals.sent / ROOMS)} messages in, ${Math.round(totals.received / ROOMS)} out, ${Math.round(totals.bytes / ROOMS / 1024)} KB out, ${Math.round(totals.changes / ROOMS)} changes`)
  for (const p of played) if (p.status === 'fulfilled') p.value.seats.forEach((s) => s.ws.close())
  }
} finally {
  await stopWorker()
  rmSync(store, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
process.exit(failed ? 1 : 0)
