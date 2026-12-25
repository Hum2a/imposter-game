import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

import { shareSame } from '../src/lib/share-same.ts'

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

test('unchanged parts keep their identity, and the rest is exactly the new state', () => {
  const before = { phase: 'voting', players: { a: { name: 'Ada', votes: [1, 2] }, b: { name: 'Bob', votes: [] } }, gone: 1 }
  assert.equal(shareSame(before, copy(before)), before)
  const after = { phase: 'voting', players: { a: { name: 'Ada', votes: [1, 2] }, b: { name: 'Bob', votes: [3] } } }
  const mixed = shareSame(before, copy(after))
  assert.deepEqual(mixed, after)
  assert.equal(mixed.players.a, before.players.a)
  assert.notEqual(mixed.players.b, before.players.b)
  assert.equal(before.players.b.votes.length, 0, 'the old state is left alone')
})

test('nothing is taken for the same by mistake', () => {
  for (const [a, b] of [[[1], { 0: 1 }], [{ a: undefined }, { b: undefined }], [{ a: 1, b: 2 }, { b: 2 }], [null, {}], [{}, null], [[1, 2], [2, 1]], [{ a: 1 }, { a: '1' }]] as const) {
    assert.deepEqual(shareSame(a, b), b)
    assert.notEqual(shareSame(a, b), a)
  }
})

test('every picture says how big it is, so nothing jumps when it arrives', () => {
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))
  for (const f of files) {
    const text = readFileSync(new URL(`../src/${f.replaceAll('\\', '/')}`, import.meta.url), 'utf8')
    for (const [tag] of text.matchAll(/<img\b[\s\S]*?\/>/g)) assert.match(tag, /width=[\s\S]*height=/, `${f}: ${tag.slice(0, 60)}`)
  }
})
