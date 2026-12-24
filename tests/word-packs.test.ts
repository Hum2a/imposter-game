import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_WORD_PACK_ID,
  getWordPack,
  isValidPackId,
  parsePack,
  WORD_PACKS,
} from '../server/src/word-packs.ts'
import { CLUES } from '../server/src/clue-bank.ts'
import { WORD_PACK_OPTIONS } from '../src/data/word-pack-options.ts'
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

test('the lobby offers exactly the packs the server has', () => {
  assert.deepEqual(WORD_PACK_OPTIONS.map((o) => o.id).sort(), Object.keys(WORD_PACKS).sort())
})

/** The fewest pairs each pack promises. */
const SIZES: Record<string, number> = { classic: 150 }

test('packs are as big as promised, rated, and not lopsided', () => {
  for (const pack of Object.values(WORD_PACKS)) {
    assert.ok(pack.pairs.length >= (SIZES[pack.id] ?? 1), `${pack.id}: ${pack.pairs.length}`)
    assert.equal(pack.levels.length, pack.pairs.length)
    if (pack.pairs.length < 50) continue
    for (const similarity of [1, 2, 3]) {
      const share = pack.levels.filter((l) => l.similarity === similarity).length / pack.pairs.length
      assert.ok(share > 0.05 && share < 0.75, `${pack.id}: ${share} of pairs have similarity ${similarity}`)
    }
  }
})

test('no pair appears twice, in either order, in any pack', () => {
  const seen = new Map<string, string>()
  for (const pack of Object.values(WORD_PACKS)) {
    for (const pair of pack.pairs) {
      const key = pair.map((w) => w.toLowerCase()).sort().join(' / ')
      assert.equal(seen.get(key), undefined, `${key} is in ${seen.get(key)} and ${pack.id}`)
      seen.set(key, pack.id)
    }
  }
})

test('every word has five different clues that give nothing away', () => {
  for (const pack of Object.values(WORD_PACKS)) {
    for (const [word, clues] of Object.entries(pack.clues)) {
      assert.equal(CLUES[word], clues, `${word} has two sets of clues`)
    }
    for (const pair of pack.pairs) {
      const words = pair.map((w) => w.toLowerCase())
      const [a, b] = words.map((w) => CLUES[w]?.split(' ') ?? [])
      for (const clues of [a!, b!]) {
        assert.equal(new Set(clues).size, 5, `${pair}: ${clues}`)
        for (const clue of clues.slice(0, 4)) {
          assert.match(clue, /^[a-z]+$/)
          assert.ok(!words.some((w) => w === clue || w.split(' ').includes(clue)), `${pair}: ${clue}`)
          assert.equal(textFailsProfanityFilter(clue), false, clue)
        }
      }
      assert.ok(b!.slice(0, 4).some((c) => !a!.includes(c)), `${pair} share every clue`)
    }
  }
})

test('a badly written pack line is refused', () => {
  const good = '# food\nPie=a b c d 🥧/Tart=e f g h 🥧 21'
  assert.deepEqual(parsePack('x', 'X', good).levels, [{ similarity: 2, difficulty: 1 }])
  for (const bad of ['Pie/Tart 21', '# food\nPie/Tart', '# food\nPie 21', '# food\nPie/Tart 41']) {
    assert.throws(() => parsePack('x', 'X', bad), /Bad line in word pack x/)
  }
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
