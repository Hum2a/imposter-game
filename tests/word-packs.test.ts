import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_WORD_PACK_ID,
  getWordPack,
  isValidPackId,
  WORD_PACKS,
} from '../server/src/word-packs.ts'
import { pairFailsProfanityFilter, textFailsProfanityFilter } from '../server/src/word-profanity.ts'

test('every word pack is non-empty, well-formed and profanity-free', () => {
  const packs = Object.values(WORD_PACKS)
  assert.ok(packs.length >= 1)
  for (const pack of packs) {
    assert.ok(pack.id.length > 0)
    assert.ok(pack.label.length > 0)
    assert.ok(pack.pairs.length > 0, `pack ${pack.id} has no pairs`)
    const seen = new Set<string>()
    for (const [word, imposterWord] of pack.pairs) {
      assert.ok(word.trim().length > 0, `pack ${pack.id} has an empty word`)
      assert.ok(imposterWord.trim().length > 0, `pack ${pack.id} has an empty imposter word`)
      assert.notEqual(
        word.toLowerCase(),
        imposterWord.toLowerCase(),
        `pack ${pack.id} pair ${word}/${imposterWord} is identical`
      )
      assert.equal(
        pairFailsProfanityFilter(word, imposterWord),
        false,
        `pack ${pack.id} pair ${word}/${imposterWord} fails the profanity filter`
      )
      const key = `${word.toLowerCase()}|${imposterWord.toLowerCase()}`
      assert.ok(!seen.has(key), `pack ${pack.id} duplicates pair ${key}`)
      seen.add(key)
    }
  }
})

test('pack ids are consistent and the default pack exists', () => {
  for (const [key, pack] of Object.entries(WORD_PACKS)) {
    assert.equal(pack.id, key)
    assert.equal(isValidPackId(key), true)
    assert.equal(getWordPack(key), pack)
  }
  assert.ok(WORD_PACKS[DEFAULT_WORD_PACK_ID])
  assert.equal(isValidPackId('no-such-pack'), false)
  assert.equal(getWordPack('no-such-pack'), WORD_PACKS[DEFAULT_WORD_PACK_ID])
})

test('profanity filter catches blocked tokens but not substrings', () => {
  assert.equal(textFailsProfanityFilter('shit'), true)
  assert.equal(textFailsProfanityFilter('oh SHIT!'), true)
  assert.equal(pairFailsProfanityFilter('apple', 'shit'), true)
  assert.equal(pairFailsProfanityFilter('apple', 'orange'), false)
  // Whole-token matching: innocent words containing a blocked substring pass.
  assert.equal(textFailsProfanityFilter('shiitake'), false)
  assert.equal(textFailsProfanityFilter('class'), false)
  assert.equal(textFailsProfanityFilter(''), false)
})
