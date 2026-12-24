import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { resolveSiteRoute } from '../src/lib/site-routes.ts'
import { TUTORIAL_IMPOSTER, TUTORIAL_SEATS, checkTutorialClue, tutorialVotes } from '../src/lib/tutorial.ts'

test('practice clues follow the real one-word rule and cannot give the word away', () => {
  assert.equal(checkTutorialClue('Towel', 'Beach'), null)
  assert.equal(checkTutorialClue(' ', 'Beach'), 'needOneWord')
  assert.equal(checkTutorialClue('sun cream', 'Beach'), 'needOneWord')
  assert.equal(checkTutorialClue('beachy', 'Beach'), 'tooObvious')
})

test('the imposter is caught whoever the player votes for', () => {
  TUTORIAL_SEATS.forEach((_, i) => {
    const votes = tutorialVotes(i)
    assert.equal(votes[0]!.name, TUTORIAL_SEATS[TUTORIAL_IMPOSTER]!.name)
    assert.ok(votes[0]!.count > votes[1]!.count)
    assert.equal(votes.reduce((n, v) => n + v.count, 0), 4)
  })
})

test('the practice round has its own page and every script line in both languages', () => {
  assert.equal(resolveSiteRoute('/tutorial', '', { discordActivity: false, mock: false }), 'tutorial')
  const [en, es] = ['en.json', 'es.overrides.json'].map(
    (f) => JSON.parse(readFileSync(new URL(`../src/i18n/locales/${f}`, import.meta.url), 'utf8')).tutorial
  )
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort())
  for (const step of ['word', 'clue', 'suspect', 'vote', 'reveal']) {
    assert.ok(en[`${step}Title`] && en[`${step}Body`], step)
  }
})
