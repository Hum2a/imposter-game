import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { emptySeats, talkPrompt, TALK_PROMPTS } from '../src/lib/table-talk.ts'

test('empty chairs invite a proper game, then one more until the ring is full', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7, 8, 12].map(emptySeats), [4, 3, 2, 1, 1, 1, 1, 0, 0])
})

test('every prompt exists in every language', () => {
  for (const file of ['en.json', 'es.json', 'pt.json']) {
    const { talk } = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${file}`, import.meta.url), 'utf8'))
    const shown = Array.from({ length: TALK_PROMPTS }, (_, turn) => talk[talkPrompt(turn)])
    assert.ok(shown.every((text) => typeof text === 'string' && text.length > 0), file)
    assert.equal(new Set(shown).size, TALK_PROMPTS, file)
    assert.equal(talk[talkPrompt(TALK_PROMPTS)], shown[0], 'comes round again')
  }
})
