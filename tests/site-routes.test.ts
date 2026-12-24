import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveSiteRoute } from '../src/lib/site-routes.ts'
import { sanitizeClueDraft } from '../src/lib/clue-input.ts'
import { normalizeLobbyCode, partyRoomIdFromNormalizedCode } from '../src/lib/party-room.ts'

const web = { discordActivity: false, mock: false }

test('web home is a landing page unless a room code is in the URL', () => {
  assert.equal(resolveSiteRoute('/', '', web), 'landing')
  assert.equal(resolveSiteRoute('/', '?room=ABCD', web), 'play')
  assert.equal(resolveSiteRoute('/play', '', web), 'play')
  assert.equal(resolveSiteRoute('/about/', '', web), 'about')
  assert.equal(resolveSiteRoute('/how-to-play', '', web), 'how-to-play')
  assert.equal(resolveSiteRoute('/daily', '', web), 'daily')
  assert.equal(resolveSiteRoute('/terms', '', web), 'terms')
  assert.equal(resolveSiteRoute('/privacy', '', web), 'privacy')
  assert.equal(resolveSiteRoute('/nope', '', web), 'not-found')
})

test('Discord and mock sessions skip the landing page', () => {
  assert.equal(resolveSiteRoute('/', '', { discordActivity: true, mock: false }), 'play')
  assert.equal(resolveSiteRoute('/', '', { discordActivity: false, mock: true }), 'play')
})

test('clue drafts and lobby codes match the server rules', () => {
  assert.equal(sanitizeClueDraft('Ice cream!', true), 'Icecream')
  assert.equal(sanitizeClueDraft('ice-cream', false), 'ice-cream')
  assert.equal(normalizeLobbyCode(' ab-cd12 '), 'ABCD12')
  assert.equal(normalizeLobbyCode('abc'), null)
  assert.equal(partyRoomIdFromNormalizedCode('ABCD'), 'lobby-ABCD')
})
