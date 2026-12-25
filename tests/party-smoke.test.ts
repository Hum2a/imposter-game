import assert from 'node:assert/strict'
import { test } from 'node:test'
import PartySocket from 'partysocket'
import { unstable_dev, type Unstable_DevWorker } from 'wrangler'

type Snapshot = {
  phase?: string
  hostId?: string
  word?: string
  imposterWord?: string
  players?: Record<string, { id: string; isImposter?: boolean; isSpectator?: boolean }>
  hasCustomNextRound?: boolean
  type?: string
  code?: string
}

function track(socket: PartySocket) {
  const messages: Snapshot[] = []
  const waiters: Array<(message: Snapshot) => void> = []
  socket.addEventListener('message', (event) => {
    let data: Snapshot
    try {
      data = JSON.parse(String(event.data)) as Snapshot
    } catch {
      return
    }
    messages.push(data)
    for (const waiter of [...waiters]) waiter(data)
  })
  return {
    messages,
    waitFor(predicate: (message: Snapshot) => boolean, timeoutMs = 30_000) {
      const existing = messages.find(predicate)
      if (existing) return Promise.resolve(existing)
      return new Promise<Snapshot>((resolve, reject) => {
        const timer = setTimeout(() => {
          waiters.splice(waiters.indexOf(onMessage), 1)
          reject(new Error(`timed out waiting for state; last=${JSON.stringify(messages.at(-1))}`))
        }, timeoutMs)
        const onMessage = (message: Snapshot) => {
          if (!predicate(message)) return
          clearTimeout(timer)
          waiters.splice(waiters.indexOf(onMessage), 1)
          resolve(message)
        }
        waiters.push(onMessage)
      })
    },
  }
}

function openSocket(host: string, room: string, prefix?: string) {
  const socket = new PartySocket({
    host,
    party: 'main',
    room,
    ...(prefix ? { prefix } : {}),
    maxRetries: 0,
    // The usual 4 seconds are not enough for a cold start on a busy computer.
    connectionTimeout: 30_000,
  })
  const tracked = track(socket)
  return { socket, ...tracked }
}

function sendWhenOpen(socket: PartySocket, payload: unknown) {
  const send = () => socket.send(JSON.stringify(payload))
  if (socket.readyState === WebSocket.OPEN) send()
  else socket.addEventListener('open', send, { once: true })
}

test('two clients join a local party worker and receive opposite roles', { timeout: 120_000 }, async () => {
  const worker: Unstable_DevWorker = await unstable_dev('server/src/index.ts', {
    config: 'wrangler.party.toml',
    ip: '127.0.0.1',
    // Its own storage: a running `npm run dev:party` uses the same folder on disk.
    persist: false,
    experimental: { disableExperimentalWarning: true },
    vars: {
      JOIN_VERIFY: 'false',
      WORD_PROFANITY_FILTER: 'false',
      JOIN_JWT_REQUIRED: 'false',
      ALLOWED_WEB_ORIGINS: '',
      ALLOW_DISCORD_ACTIVITY_ORIGINS: 'true',
    },
  })
  const host = `${worker.address}:${worker.port}`
  const room = `smoke-${crypto.randomUUID()}`
  const sockets: PartySocket[] = []

  try {
    const viaDiscordPath = openSocket(host, room, 'party/parties')
    const direct = openSocket(host, room)
    sockets.push(viaDiscordPath.socket, direct.socket)

    await viaDiscordPath.waitFor((message) => message.phase === 'lobby')
    sendWhenOpen(direct.socket, { type: 'JOIN', userId: 'ada', name: 'Ada', avatar: 'a' })

    const afterAda = await viaDiscordPath.waitFor(
      (message) => message.phase === 'lobby' && Boolean(message.players?.ada)
    )
    assert.equal(afterAda.hostId, 'ada')

    const grace = openSocket(host, room)
    sockets.push(grace.socket)
    sendWhenOpen(grace.socket, { type: 'JOIN', userId: 'grace', name: 'Grace', avatar: 'g' })

    const lobby = await direct.waitFor(
      (message) =>
        message.phase === 'lobby' &&
        Boolean(message.players?.ada) &&
        Boolean(message.players?.grace)
    )
    assert.equal(lobby.hostId, 'ada')
    assert.equal(Object.keys(lobby.players ?? {}).length, 2)

    direct.socket.send(
      JSON.stringify({ type: 'SET_NEXT_WORDS', word: 'apple', imposterWord: 'orange' })
    )
    await direct.waitFor((message) => message.hasCustomNextRound === true)
    direct.socket.send(JSON.stringify({ type: 'START_GAME' }))

    const adaState = await direct.waitFor((message) => message.phase === 'clue_write')
    const graceState = await grace.waitFor((message) => message.phase === 'clue_write')

    const adaImposter = adaState.players?.ada?.isImposter === true
    const graceImposter = graceState.players?.grace?.isImposter === true
    assert.equal(adaImposter === graceImposter, false)
    assert.equal(adaState.players?.grace?.isImposter, false)
    assert.equal(graceState.players?.ada?.isImposter, false)

    const imposter = adaImposter ? adaState : graceState
    const crew = adaImposter ? graceState : adaState
    assert.equal(imposter.word, '')
    assert.equal(imposter.imposterWord, 'orange')
    assert.equal(crew.word, 'apple')
    assert.equal(crew.imposterWord, '')
  } finally {
    for (const socket of sockets) socket.close()
    await worker.stop()
  }
})
