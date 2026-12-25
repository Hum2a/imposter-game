import assert from 'node:assert/strict'
import { test } from 'node:test'
import { securityHeaders } from '../vite-plugin-headers.ts'

const policyOf = (...args: Parameters<typeof securityHeaders>) => securityHeaders(...args)['Content-Security-Policy']!

test('the policy allows the addresses a build uses, sockets included, and no others', () => {
  const policy = policyOf({ party: 'party.example.workers.dev', supabase: 'https://abc.supabase.co/', token: 'https://oauth.example.workers.dev/api/token' })
  assert.match(policy, /connect-src 'self' https:\/\/party\.example\.workers\.dev wss:\/\/party\.example\.workers\.dev https:\/\/abc\.supabase\.co https:\/\/oauth\.example\.workers\.dev;/)
  assert.doesNotMatch(policy, /plausible|localhost|127\.0\.0\.1/)
  assert.match(policyOf({ party: 'localhost:1999' }), /connect-src 'self' http:\/\/localhost:1999 ws:\/\/localhost:1999;/)
  assert.match(policyOf({ party: '', supabase: 'not an address' }), /connect-src 'self';/)
})

test('scripts must be ours, and only Discord may show the game inside another page', () => {
  const policy = policyOf({ party: '' }, ['go()'])
  const scripts = /script-src ([^;]*)/.exec(policy)![1]!
  assert.match(scripts, /^'self' 'sha256-[A-Za-z0-9+/]{43}='$/)
  assert.match(policy, /frame-ancestors 'self' https:\/\/discord\.com https:\/\/\*\.discord\.com https:\/\/\*\.discordsays\.com$/)
  assert.match(policy, /object-src 'none'/)
})

test('analytics is allowed only when it is switched on', () => {
  assert.match(policyOf({ party: '', plausible: 'https://plausible.io/js/script.manual.js' }), /script-src 'self' https:\/\/plausible\.io;.*connect-src 'self' https:\/\/plausible\.io;/)
})

test('every header fits on one line of the headers file', () => {
  for (const value of Object.values(securityHeaders({ party: 'a.b' }))) assert.ok(!value.includes('\n') && value.length < 1_900)
})
