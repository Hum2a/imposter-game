import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'

import { EVERY_MS, PATIENCE_MS, startHeartbeat } from '../src/lib/heartbeat.ts'

function line(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const it = { readyState: 1, sent: [] as string[], again: 0, send: (x: string) => it.sent.push(x), reconnect: () => void it.again++ }
  return it
}

test('knocks now and then, and an answer keeps the line', (t) => {
  const ws = line(t)
  const beat = startHeartbeat(ws)
  for (let n = 1; n <= 3; n++) {
    t.mock.timers.tick(EVERY_MS)
    assert.equal(ws.sent.length, n)
    beat.heard()
    t.mock.timers.tick(PATIENCE_MS)
  }
  assert.equal(ws.again, 0)
  beat.stop()
})

test('a line that stays silent is opened again', (t) => {
  const ws = line(t)
  const beat = startHeartbeat(ws)
  t.mock.timers.tick(EVERY_MS)
  t.mock.timers.tick(PATIENCE_MS)
  assert.equal(ws.again, 1)
  beat.stop()
})

test('says nothing on a closed line, and nothing at all after stopping', (t) => {
  const ws = line(t)
  const beat = startHeartbeat(ws)
  ws.readyState = 3
  t.mock.timers.tick(EVERY_MS)
  assert.deepEqual(ws.sent, [])
  ws.readyState = 1
  t.mock.timers.tick(EVERY_MS)
  beat.stop()
  t.mock.timers.tick(EVERY_MS * 3)
  assert.equal(ws.sent.length, 1)
  assert.equal(ws.again, 0)
})
