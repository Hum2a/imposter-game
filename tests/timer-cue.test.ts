import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ringLeft, timerCue } from '../src/lib/timer-cue.ts'

test('one warning at ten, a tick for each of the last five, and silence otherwise', () => {
  const cues = Array.from({ length: 13 }, (_, left) => timerCue(left))
  assert.deepEqual(cues, [null, 'tick', 'tick', 'tick', 'tick', 'tick', null, null, null, null, 'warn', null, null])
})

test('the ring empties with the clock and never overflows', () => {
  assert.equal(ringLeft(30, 60), 0.5)
  assert.equal(ringLeft(0, 60), 0)
  assert.equal(ringLeft(90, 60), 1, 'added time')
  assert.equal(ringLeft(5, 0), 0)
})
