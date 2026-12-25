import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Wakeups } from '../server/src/wakeups.ts'

function storage() {
  const kept = new Map<string, unknown>()
  const it = {
    alarm: null as number | null,
    writes: 0,
    get: async <T>(key: string) => structuredClone(kept.get(key)) as T | undefined,
    put: async (key: string, value: unknown) => {
      it.writes += 1
      kept.set(key, structuredClone(value))
    },
    setAlarm: async (at: number) => void (it.alarm = at),
    deleteAlarm: async () => void (it.alarm = null),
  }
  return it
}

test('one alarm, always for the wait that ends first', () => {
  const s = storage()
  const w = new Wakeups(s)
  w.set('quiet', 1000)
  w.set('list', 200)
  assert.equal(s.alarm, 200)
  assert.deepEqual(w.due(250), ['list'])
  assert.equal(s.alarm, 1000)
  w.clear('quiet')
  assert.equal(s.alarm, null)
})

test('an alarm that rings early or twice does nothing', () => {
  const s = storage()
  const w = new Wakeups(s)
  w.set('quiet', 1000)
  assert.deepEqual(w.due(999), [])
  assert.equal(s.alarm, 1000)
  assert.deepEqual(w.due(1000), ['quiet'])
  assert.deepEqual(w.due(1000), [])
})

test('a little later is not worth a write, earlier always is', () => {
  const s = storage()
  const w = new Wakeups(s)
  w.set('quiet', 1000, 100)
  w.set('quiet', 1100, 100)
  assert.equal(s.writes, 1)
  w.set('quiet', 1101, 100)
  w.set('quiet', 900, 100)
  assert.equal(s.writes, 3)
  assert.equal(s.alarm, 900)
})

test('waits are still there after sleeping', async () => {
  const s = storage()
  new Wakeups(s).set('list', 500)
  const woken = new Wakeups(s)
  assert.equal(woken.has('list'), false)
  await woken.load()
  assert.deepEqual(woken.due(500), ['list'])
})
