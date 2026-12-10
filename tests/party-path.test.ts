import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizePartyPathname } from '../server/src/party-path.ts'

test('party path keeps PartySocket /parties/main and accepts the Discord /party prefix', () => {
  assert.equal(normalizePartyPathname('/parties/main/lobby-ABC'), '/parties/main/lobby-ABC')
  assert.equal(
    normalizePartyPathname('/party/parties/main/lobby-ABC'),
    '/parties/main/lobby-ABC'
  )
  assert.equal(normalizePartyPathname('/party/lobby-ABC'), '/parties/main/lobby-ABC')
  assert.equal(normalizePartyPathname('/party'), '/parties/main')
  assert.equal(normalizePartyPathname('/api/token'), '/api/token')
})
