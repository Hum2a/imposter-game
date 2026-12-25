import assert from 'node:assert/strict'
import { test } from 'node:test'

import { motionFor, parseComfort } from '../src/lib/comfort.ts'

const START = { motion: null, text: 100, spacing: false, font: 'table' }

test('settings survive being saved, and rubbish falls back to the start', () => {
  const mine = { motion: 'reduced', text: 130, spacing: true, font: 'dyslexic' }
  assert.deepEqual(parseComfort(JSON.stringify(mine)), mine)
  for (const bad of [null, '', '{', 'null', '[]', '{"text":900,"font":"wingdings","motion":"loud","spacing":"yes"}']) {
    assert.deepEqual(parseComfort(bad), START)
  }
})

test('movement follows the device until the player chooses', () => {
  assert.equal(motionFor(null, false), 'full')
  assert.equal(motionFor(null, true), 'minimal')
  assert.equal(motionFor('full', true), 'full')
  assert.equal(motionFor('reduced', false), 'reduced')
})
