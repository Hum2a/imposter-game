import assert from 'node:assert/strict'
import { test } from 'node:test'

import { drift } from '../scripts/soak.mjs'

const run = (heap: (minute: number) => number) => Array.from({ length: 65 }, (_, i) => ({ heapMB: heap(i) }))
const grew = (heap: (minute: number) => number) => drift(run(heap), { heapMB: 3 })![0]!.ok === false

test('a long run fails for slow growth, not for a busy start or one odd minute', () => {
  assert.equal(grew(() => 10), false)
  assert.equal(grew((m) => 10 + m * 0.1), true)
  assert.equal(grew((m) => (m < 5 ? 2 + m : 10)), false)
  assert.equal(grew((m) => (m === 62 ? 90 : 10)), false)
})

test('too few samples say nothing', () => {
  assert.equal(drift(run(() => 1).slice(0, 8), { heapMB: 3 }), null)
})
