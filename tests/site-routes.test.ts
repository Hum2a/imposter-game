import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveSiteRoute } from '../src/lib/site-routes.ts'
import { analyticsUrl } from '../src/lib/analytics.ts'
import { sanitizeClueDraft } from '../src/lib/clue-input.ts'
import { lobbyCodeFromPath, normalizeLobbyCode, partyRoomIdFromNormalizedCode } from '../src/lib/party-room.ts'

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

test('/play/CODE shows the table first, and bad codes do not crash', () => {
  assert.equal(resolveSiteRoute('/play/ABCD12', '', web), 'invite')
  assert.equal(resolveSiteRoute('/play/', '', web), 'play')
  assert.equal(resolveSiteRoute('/player/abc', '', web), 'player')
  assert.equal(resolveSiteRoute('/tables', '', web), 'tables')
  assert.equal(resolveSiteRoute('/replay/abc', '', web), 'replay')
  assert.equal(resolveSiteRoute('/play', '?room=ABCD12', web), 'play', 'old links still work')
  assert.equal(lobbyCodeFromPath('/play/abcd12/'), 'ABCD12')
  assert.equal(lobbyCodeFromPath('/play/x'), null)
  assert.equal(lobbyCodeFromPath('/play/%E0%A4%A'), null)
})

test('room codes are left out of analytics', () => {
  assert.equal(analyticsUrl('https://x.test/play/ABCD12'), 'https://x.test/play')
  assert.equal(analyticsUrl('https://x.test/play?room=ABCD12#seat=SECRET'), 'https://x.test/play')
  assert.equal(analyticsUrl('https://x.test/about'), 'https://x.test/about')
})

test('Discord and mock sessions skip the landing page', () => {
  assert.equal(resolveSiteRoute('/', '', { discordActivity: true, mock: false }), 'play')
  assert.equal(resolveSiteRoute('/', '', { discordActivity: false, mock: true }), 'play')
  assert.equal(resolveSiteRoute('/', '?landing', { discordActivity: false, mock: true }), 'landing')
  assert.equal(resolveSiteRoute('/', '?landing', { discordActivity: true, mock: false }), 'play')
})

test('clue drafts and lobby codes match the server rules', () => {
  assert.equal(sanitizeClueDraft('Ice cream!', true), 'Icecream')
  assert.equal(sanitizeClueDraft('ice-cream', false), 'ice-cream')
  assert.equal(normalizeLobbyCode(' ab-cd12 '), 'ABCD12')
  assert.equal(normalizeLobbyCode('abc'), null)
  assert.equal(partyRoomIdFromNormalizedCode('ABCD'), 'lobby-ABCD')
})
