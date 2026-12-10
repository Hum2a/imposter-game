import assert from 'node:assert/strict'
import { test } from 'node:test'
import { partySocketConnectOptions } from '../src/lib/partykit-host.ts'
import {
  activityLaunchUrl,
  interactionResponse,
} from '../workers/discord-interactions.ts'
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

test('slash command points at the Activity launch URL', () => {
  assert.equal(activityLaunchUrl('999'), 'https://discord.com/activities/999')
  const ping = interactionResponse({ type: 1 }, '999')
  assert.deepEqual(ping, { type: 1 })
  const play = interactionResponse({ type: 2, data: { name: 'imposter' } }, '999')
  assert.equal(play?.type, 4)
  const url = JSON.stringify(play)
  assert.match(url, /discord\.com\/activities\/999/)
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
