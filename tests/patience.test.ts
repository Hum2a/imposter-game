import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withPatience } from '../src/lib/patience.ts'

test('an answer in time counts, silence is given up on, and a refusal still says why', async () => {
  assert.equal(await withPatience(Promise.resolve('profile'), 50, () => 'guest'), 'profile')
  assert.equal(await withPatience(new Promise(() => {}), 5, () => 'guest'), 'guest')
  await assert.rejects(withPatience(Promise.reject(new Error('no')), 50, () => 'guest'), /no/)
})
