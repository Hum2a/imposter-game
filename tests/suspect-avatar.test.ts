import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isWebAvatarId, webAvatarTokenFromPresetId } from '../src/data/avatar-presets.ts'
import { parseSuspect, randomSuspect, suspectFor, suspectToken, SUSPECT_LAYERS, SUSPECT_PARTS } from '../src/lib/suspect-avatar.ts'

test('a suspect survives the trip through its token', () => {
  for (let i = 0; i < 200; i++) {
    const suspect = randomSuspect()
    assert.deepEqual(parseSuspect(suspectToken(suspect)), suspect)
  }
  assert.equal(suspectToken({ skin: 2, face: 0, hat: 3, extra: 1, coat: 4 }), 's:20314')
})

test('tokens we cannot draw are refused', () => {
  for (const bad of ['', null, undefined, 's:', 's:1234', 's:123456', 's:90000', 's:00090', 's:0000x', 'p:fox', '20314', 's:20314 ']) {
    assert.equal(parseSuspect(bad), null, String(bad))
  }
})

test('an id keeps its face, and different ids spread over every part', () => {
  assert.deepEqual(suspectFor('local-1'), suspectFor('local-1'))
  const crowd = Array.from({ length: 400 }, (_, i) => suspectFor(`local-${i}`))
  for (const part of SUSPECT_LAYERS) {
    assert.equal(new Set(crowd.map((s) => s[part])).size, SUSPECT_PARTS[part], part)
  }
  assert.ok(new Set(crowd.map(suspectToken)).size > 380)
})

test('emoji and suspects are both valid picks', () => {
  assert.equal(webAvatarTokenFromPresetId('fox'), 'p:fox')
  assert.equal(webAvatarTokenFromPresetId('s:20314'), 's:20314')
  assert.ok(isWebAvatarId('fox') && isWebAvatarId('s:20314'))
  assert.ok(!isWebAvatarId('s:99999') && !isWebAvatarId('nope') && !isWebAvatarId(null) && !isWebAvatarId('__proto__'))
})
