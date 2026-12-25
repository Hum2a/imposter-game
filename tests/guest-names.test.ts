import assert from 'node:assert/strict'
import { test } from 'node:test'
import { textFailsProfanityFilter } from '../server/src/word-profanity.ts'
import { GUEST_NAME_LISTS, isGuestName, makeGuestName } from '../src/lib/guest-names.ts'

test('every guest name is clean, short enough and recognised', () => {
  for (const { first, second } of GUEST_NAME_LISTS) {
    assert.equal(new Set(first).size * new Set(second).size, 576)
    for (const a of first) {
      for (const b of second) {
        const name = `${a} ${b}`
        assert.ok(name.length <= 40 && !textFailsProfanityFilter(name), name)
        assert.ok(isGuestName(name), name)
      }
    }
  }
  assert.equal(isGuestName('Humpty'), false)
  assert.equal(isGuestName('Sneaky Otter 2'), false)
})

test('a reroll always changes the name, in the player’s language', () => {
  const same = () => 0
  const name = makeGuestName('en', '', same)
  assert.notEqual(makeGuestName('en', name, same), name)
  const last = () => 0.999999
  assert.notEqual(makeGuestName('es-ES', makeGuestName('es', '', last), last), makeGuestName('es', '', last))
  assert.ok(GUEST_NAME_LISTS[1]!.first.includes(makeGuestName('es-MX').split(' ')[0]!))
  assert.ok(GUEST_NAME_LISTS[2]!.first.includes(makeGuestName('pt-BR').split(' ')[0]!))
})
