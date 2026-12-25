import assert from 'node:assert/strict'
import { test } from 'node:test'

import { motionFor } from '../src/lib/comfort.ts'
import { isWeak, slowTwice } from '../src/lib/device.ts'

test('weak phones are spotted, and silence is not held against a browser', () => {
  assert.equal(isWeak({ memory: 2, cores: 8 }), true)
  assert.equal(isWeak({ memory: 4, cores: 4 }), true)
  assert.equal(isWeak({ memory: 4, cores: 8 }), false)
  assert.equal(isWeak({ memory: 8, cores: 4 }), false)
  assert.equal(isWeak({ memory: 8, cores: 8, saveData: true }), true)
  assert.equal(isWeak({}), false)
  assert.equal(isWeak({ cores: 2 }), false)
})

test('one slow moment is forgiven, two in a row are not', () => {
  const slow = slowTwice()
  assert.deepEqual([20, 60, 20, 30].map(slow), [false, false, false, true])
})

test('a weak device drops decoration, but the player and the device settings come first', () => {
  assert.equal(motionFor(null, false, true), 'reduced')
  assert.equal(motionFor('full', false, true), 'full')
  assert.equal(motionFor(null, true, true), 'minimal')
})
