import assert from 'node:assert/strict'
import { test } from 'node:test'
import { partySocketConnectOptions } from '../src/lib/partykit-host.ts'
import { presenceOf } from '../src/lib/discord-presence.ts'
import { interactionResponse } from '../workers/discord-interactions.ts'
import { verifyDiscordInteractionSignature } from '../workers/discord-signature.ts'

test('Discord Activity uses the /party proxy and PartyServer party routing', () => {
  assert.deepEqual(
    partySocketConnectOptions({
      configuredHost: 'imposter-party.example.workers.dev',
      discordActivity: true,
      pageHost: '123.discordsays.com',
      pageProtocol: 'https:',
    }),
    {
      host: '123.discordsays.com',
      party: 'main',
      protocol: 'wss',
      prefix: 'party/parties',
    }
  )
  assert.deepEqual(
    partySocketConnectOptions({
      configuredHost: '127.0.0.1:1999',
      discordActivity: false,
      pageHost: 'localhost:5173',
      pageProtocol: 'http:',
    }),
    { host: '127.0.0.1:1999', party: 'main' }
  )
})

test('the slash command opens the game, and others say so privately', () => {
  assert.deepEqual(interactionResponse({ type: 1 }), { type: 1 })
  assert.deepEqual(interactionResponse({ type: 2, data: { name: 'imposter' } }), { type: 12 })
  const other = interactionResponse({ type: 2, data: { name: 'chess' } })
  assert.equal(other?.type, 4)
  assert.equal(other?.data?.flags, 64)
  assert.equal(interactionResponse({ type: 3 }), null)
})

test('Discord status says the same for everybody and gives nothing away', () => {
  const player = (id: string, over = {}) => ({ id, name: `Name-${id}`, avatar: '', ...over })
  const table = (mine: object) => ({
    phase: 'voting',
    round: 3,
    word: 'lighthouse',
    myWord: 'lighthouse',
    ...mine,
    players: {
      a: player('a', { isImposter: true, word: 'lamp' }),
      b: player('b'),
      c: player('c', { isBot: true }),
      d: player('d', { isSpectator: true }),
    },
  })
  const t = (key: string, values?: Record<string, unknown>) => `${key} ${JSON.stringify(values ?? {})}`
  const crew = presenceOf(table({ isImposter: false }) as never, t)
  assert.deepEqual(crew, presenceOf(table({ isImposter: true, myWord: 'lamp' }) as never, t))
  assert.match(crew.state, /"round":3/)
  assert.match(crew.state, /\\"count\\":2/)
  assert.doesNotMatch(JSON.stringify(crew), /light|lamp|Name-|imposter/i)
})

test('interaction signatures reject tampering', async () => {
  const keys = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const publicKeyHex = [...raw].map((b) => b.toString(16).padStart(2, '0')).join('')
  const timestamp = '1700000000'
  const body = '{"type":1}'
  const sig = new Uint8Array(
    await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(timestamp + body))
  )
  const signatureHex = [...sig].map((b) => b.toString(16).padStart(2, '0')).join('')
  assert.equal(
    await verifyDiscordInteractionSignature(publicKeyHex, signatureHex, timestamp, body),
    true
  )
  assert.equal(
    await verifyDiscordInteractionSignature(publicKeyHex, signatureHex, timestamp, '{"type":2}'),
    false
  )
})
