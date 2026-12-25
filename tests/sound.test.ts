import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CUES } from '../src/lib/cues.ts'
import { BUZZES, buzzPattern, type BuzzId } from '../src/lib/haptics.ts'
import { moodFor, noteHz, notesAt, stepLength, STEPS, TUNES, type Mood } from '../src/lib/music.ts'
import { parseSoundSettings } from '../src/lib/sound-settings.ts'

const moods = Object.keys(TUNES) as Mood[]

test('sound starts off, and somebody who had it on keeps it on', () => {
  assert.equal(parseSoundSettings(null, null, false).on, false)
  assert.equal(parseSoundSettings(null, '1', false).on, true)
  assert.equal(parseSoundSettings('{"on":false}', '1', false).on, false, 'the newer choice wins')
})

test('damaged settings fall back one by one', () => {
  const plain = parseSoundSettings(null, null, false)
  for (const bad of ['', 'nope', 'null', '[]', '{"music":7,"effects":"loud","buzz":"earthquake"}']) {
    assert.deepEqual(parseSoundSettings(bad, null, false), plain, bad)
  }
  assert.equal(parseSoundSettings('{"music":0,"effects":9}', null, false).music, 0)
})

test('less motion means no buzz until it is asked for', () => {
  assert.equal(parseSoundSettings(null, null, true).buzz, 'off')
  assert.equal(parseSoundSettings('{"buzz":"strong"}', null, true).buzz, 'strong')
})

test('every buzz has its own shape, and strong keeps the shape', () => {
  const ids = Object.keys(BUZZES) as BuzzId[]
  assert.equal(new Set(ids.map((id) => BUZZES[id].join())).size, ids.length)
  for (const id of ids) {
    const subtle = buzzPattern(id, 'subtle')
    const strong = buzzPattern(id, 'strong')
    assert.deepEqual(buzzPattern(id, 'off'), [])
    assert.deepEqual(subtle.filter((_, i) => i % 2), strong.filter((_, i) => i % 2), `${id} gaps`)
    assert.ok(strong[0]! > subtle[0]!)
    assert.ok(id in CUES, `${id} has a sound too`)
  }
})

test('every tune is four whole bars of notes an ear can follow', () => {
  for (const mood of moods) {
    for (const part of ['bass', 'lead', 'taps'] as const) {
      const steps = TUNES[mood][part].trim().split(/\s+/)
      assert.equal(steps.length, STEPS, `${mood} ${part}`)
      if (part === 'taps') continue
      for (const name of steps.filter((s) => s !== '.')) {
        assert.ok(noteHz(name) > 60 && noteHz(name) < 1200, `${mood} ${name}`)
      }
    }
    assert.ok(stepLength(mood, 0) > 0.1 && stepLength(mood, 1) > 0.1)
  }
  assert.ok(Math.abs(noteHz('A4') - 440) < 0.001)
  assert.ok(Math.abs(noteHz('C4') - 261.63) < 0.01)
})

test('the lead rests every other time round', () => {
  const plays = (round: number) =>
    Array.from({ length: STEPS }, (_, i) => notesAt('lounge', i, round)).flat().filter((n) => n.voice === 'pluck').length
  assert.equal(plays(0), 0)
  assert.ok(plays(1) > 0)
})

test('the verdict gets silence and every other phase gets music', () => {
  assert.equal(moodFor('reveal'), null)
  for (const phase of ['lobby', 'clue_write', 'clue_reveal', 'discussion', 'voting', 'defence', 'final_guess'] as const) {
    assert.ok(moodFor(phase), phase)
  }
})
