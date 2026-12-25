import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  discordActivityOriginsAllowed,
  isWebSocketOriginAllowed,
  parseAllowedWebOrigins,
} from '../server/src/allowed-origins.ts'

test('parseAllowedWebOrigins splits, trims and drops empties', () => {
  assert.deepEqual(parseAllowedWebOrigins(undefined), [])
  assert.deepEqual(parseAllowedWebOrigins(''), [])
  assert.deepEqual(parseAllowedWebOrigins('   '), [])
  assert.deepEqual(parseAllowedWebOrigins('https://a.example'), ['https://a.example'])
  assert.deepEqual(parseAllowedWebOrigins(' https://a.example , https://b.example ,, '), [
    'https://a.example',
    'https://b.example',
  ])
})

test('empty allowlist allows any origin (feature off)', () => {
  assert.equal(isWebSocketOriginAllowed(null, [], false), true)
  assert.equal(isWebSocketOriginAllowed('https://anything.example', [], false), true)
})

test('allowlisted origin passes, others and missing origin fail', () => {
  const list = ['https://game.example']
  assert.equal(isWebSocketOriginAllowed('https://game.example', list, false), true)
  assert.equal(isWebSocketOriginAllowed('https://evil.example', list, false), false)
  assert.equal(isWebSocketOriginAllowed(null, list, false), false)
  assert.equal(isWebSocketOriginAllowed('', list, false), false)
  // Exact match only: no suffix/subdomain tricks.
  assert.equal(isWebSocketOriginAllowed('https://game.example.evil.example', list, false), false)
  assert.equal(isWebSocketOriginAllowed('https://sub.game.example', list, false), false)
})

test('Discord Activity proxy origin passes only when enabled', () => {
  const list = ['https://game.example']
  const proxy = 'https://123456789.discordsays.com'
  assert.equal(isWebSocketOriginAllowed(proxy, list, true), true)
  assert.equal(isWebSocketOriginAllowed(proxy, list, false), false)
  assert.equal(isWebSocketOriginAllowed('https://abc.discordsays.com', list, true), false)
  assert.equal(isWebSocketOriginAllowed('http://123.discordsays.com', list, true), false)
  assert.equal(isWebSocketOriginAllowed('https://123.discordsays.com.evil.example', list, true), false)
})

test('discordActivityOriginsAllowed defaults on, explicit off values disable', () => {
  assert.equal(discordActivityOriginsAllowed(undefined), true)
  assert.equal(discordActivityOriginsAllowed(''), true)
  assert.equal(discordActivityOriginsAllowed('true'), true)
  assert.equal(discordActivityOriginsAllowed('1'), true)
  assert.equal(discordActivityOriginsAllowed('false'), false)
  assert.equal(discordActivityOriginsAllowed(' FALSE '), false)
  assert.equal(discordActivityOriginsAllowed('0'), false)
  assert.equal(discordActivityOriginsAllowed('no'), false)
})

test('"*." stands for one name in front, and nothing else', () => {
  const list = ['https://*.game.example']
  assert.equal(isWebSocketOriginAllowed('https://abc123.game.example', list, false), true)
  for (const origin of ['https://game.example', 'https://.game.example', 'https://a.b.game.example', 'http://abc.game.example', 'https://evil.example/.game.example', 'https://abc.game.example.evil.example']) {
    assert.equal(isWebSocketOriginAllowed(origin, list, false), false, origin)
  }
})
