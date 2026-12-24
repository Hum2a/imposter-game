/**
 * Proves a round survives a real worker restart: starts its own party worker
 * with throwaway storage, plays into clue writing, kills it, starts it again
 * and rejoins. Run: node scripts/check-restart-recovery.mjs
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import PartySocket from 'partysocket'

const PORT = 1997
const store = mkdtempSync(path.join(tmpdir(), 'imposter-restart-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const portOpen = () =>
  new Promise((resolve) => {
    const s = net.connect(PORT, '127.0.0.1')
    s.once('connect', () => (s.destroy(), resolve(true)))
    s.once('error', () => resolve(false))
  })

async function startWorker() {
  assert.equal(await portOpen(), false, `port ${PORT} is already in use`)
  const child = spawn(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'dev', '-c', 'wrangler.party.toml',
      '--port', String(PORT), '--ip', '127.0.0.1', '--inspector-port', '0', '--persist-to', store],
    { stdio: 'ignore', detached: process.platform !== 'win32' }
  )
  for (let i = 0; i < 120 && !(await portOpen()); i++) await sleep(250)
  assert.ok(await portOpen(), 'worker did not start')
  return child
}

/** Stop only the worker tree this script started. */
async function stopWorker(child) {
  if (process.platform === 'win32') {
    await new Promise((r) => spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }).once('exit', r))
  } else {
    process.kill(-child.pid, 'SIGKILL')
  }
  for (let i = 0; i < 40 && (await portOpen()); i++) await sleep(250)
}

function player(id) {
  const ws = new PartySocket({ host: `127.0.0.1:${PORT}`, party: 'main', room: 'restart-check' })
  const p = { id, state: null, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close() }
  ws.addEventListener('open', () =>
    p.send({ type: 'JOIN', userId: id, name: id, avatar: '', seatKey: `restart-check-key-${id}` })
  )
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.phase) p.state = m
  })
  return p
}

async function until(label, fn) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return
    await sleep(100)
  }
  throw new Error(`timed out: ${label}`)
}

const IDS = ['ada', 'grace', 'linus']
const secrets = (ps) => ps.map((p) => [p.id, p.state.word, p.state.imposterWord])
let worker = await startWorker()
try {
  let ps = [player('ada')]
  await until('host seated', () => ps[0].state?.viewerId === 'ada')
  ps.push(player('grace'), player('linus'))
  await until('all seated', () => ps.every((p) => Object.keys(p.state?.players ?? {}).length === 3))
  ps[0].send({ type: 'SET_GAME_SETTINGS', writeSeconds: 120 })
  ps[0].send({ type: 'START_GAME' })
  await until('clue writing', () => ps.every((p) => p.state.phase === 'clue_write'))
  ps[1].send({ type: 'SUBMIT_CLUE', text: 'orchard' })
  await until('clue saved', () => ps[1].state.myClue === 'orchard')
  const before = secrets(ps)
  await sleep(500)
  ps.forEach((p) => p.close())
  await stopWorker(worker)
  worker = await startWorker()

  ps = IDS.map(player)
  await until('all back', () => ps.every((p) => p.state?.viewerId === p.id))
  assert.ok(ps.every((p) => p.state.phase === 'clue_write'))
  assert.deepEqual(secrets(ps), before, 'same words for the same players')
  assert.equal(ps[1].state.myClue, 'orchard')
  assert.equal(ps[0].state.hostId, 'ada')
  assert.ok(IDS.every((id) => ps[0].state.players[id].isSpectator === false))
  ps.forEach((p) => p.close())
  console.log('PASS: the round survived a real worker restart')
} finally {
  await stopWorker(worker)
  rmSync(store, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
