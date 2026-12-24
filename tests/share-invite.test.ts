import assert from 'node:assert/strict'
import test from 'node:test'
import { encode } from 'uqr'
import { canShare, shareInvite } from '../src/lib/share-invite.ts'

const failing = (name: string) => ({
  share: () => Promise.reject(Object.assign(new Error('x'), { name })),
})

test('sharing passes on the text and link, and reports what happened', async () => {
  const sent: unknown[] = []
  const nav = { share: async (d: unknown) => void sent.push(d) }
  assert.equal(await shareInvite('Join! Code ABCD', 'https://x.test/play?room=ABCD', nav), 'shared')
  assert.deepEqual(sent, [{ text: 'Join! Code ABCD', url: 'https://x.test/play?room=ABCD' }])
  assert.equal(await shareInvite('a', 'b', failing('AbortError')), 'cancelled')
  assert.equal(await shareInvite('a', 'b', failing('NotAllowedError')), 'failed')
})

test('no share button without a share menu', async () => {
  assert.equal(canShare({}), false)
  assert.equal(await shareInvite('a', 'b', {}), 'failed')
})

test('the longest invite link still makes a coarse, easy to scan code', () => {
  const { size } = encode('https://imposter-game.pages.dev/play?room=ABCDEFGHJKLMNPQR', { ecc: 'M', border: 4 })
  assert.ok(size <= 33 + 8, String(size))
})
