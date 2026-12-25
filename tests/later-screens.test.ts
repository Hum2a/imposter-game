import assert from 'node:assert/strict'
import { test } from 'node:test'

import { fileFor, laterFiles, nextFile } from '../src/lib/later-screens.ts'
import { hasSignIn } from '../src/lib/saved-sign-in.ts'

test('a file is fetched once, says when it is here, and a failed one can be tried again', async () => {
  let tries = 0
  const files = laterFiles({
    round: async () => {
      if (tries++ === 0) throw new Error('no internet')
      return 'the round'
    },
  })
  let told = 0
  files.subscribe(() => told++)
  await assert.rejects(files.fetchNow('round'))
  assert.deepEqual([files.arrived(), told], [[], 0])
  await Promise.all([files.fetchNow('round'), files.fetchNow('round')])
  assert.deepEqual([files.arrived(), told, tries, files.here.round], [['round'], 1, 2, 'the round'])
})

test('the next screens are always on their way before their phase', () => {
  assert.equal(fileFor('lobby'), null)
  assert.equal(nextFile('lobby'), fileFor('clue_write'))
  for (const phase of ['clue_write', 'clue_reveal', 'discussion', 'voting', 'defence', 'final_guess'] as const) {
    assert.equal(fileFor(phase), 'round')
    assert.equal(nextFile(phase), fileFor('reveal'))
  }
  assert.equal(nextFile('reveal'), null)
})

test('the database kit is only for a saved sign-in or one coming back in the address', () => {
  const box = (...keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null })
  const at = (search = '', hash = '') => ({ search, hash })
  assert.equal(hasSignIn(box('imposter-name', 'i18nextLng'), at('?room=ABCD')), false)
  assert.equal(hasSignIn(box('x', 'sb-abc-auth-token'), at()), true)
  assert.equal(hasSignIn(box('sb-abc-auth-token.0'), at()), true)
  for (const search of ['?code=1', '?error=denied&error_code=x']) assert.equal(hasSignIn(box(), at(search)), true)
  assert.equal(hasSignIn(box(), at('', '#access_token=1&type=recovery')), true)
})
