import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error a plain script
import { LIMITS, page, perDay, step } from '../scripts/usage.mjs'

const account = {
  periodic: [
    { dimensions: { date: '2026-12-25' }, sum: { duration: 6_600, rowsWritten: 10, inboundWebsocketMsgCount: 400 } },
    { dimensions: { date: '2026-12-24' }, sum: { duration: 1_300, rowsWritten: 0, inboundWebsocketMsgCount: 0 } },
  ],
  objects: [{ dimensions: { date: '2026-12-25' }, sum: { requests: 5 } }],
  workers: [{ dimensions: { date: '2026-12-25' }, sum: { requests: 30_000 } }],
  pages: [{ dimensions: { date: '2026-12-25' }, sum: { requests: 2_000 } }],
  stored: [{ dimensions: { date: '2026-12-25' }, max: { storedBytes: 9_000_000 } }],
}

test('adds up each day the way Cloudflare bills it', () => {
  const [today, before] = perDay(account, ['2026-12-25', '2026-12-24'])
  assert.deepEqual(today, { date: '2026-12-25', time: 6_600, requests: 25, rows: 10, worker: 32_000, tables: 9_000_000 })
  assert.equal(before.time, 1_300)
  assert.equal(before.worker, 0)
})

test('opens an issue at 50 percent, raises it at 80 and 95, and closes it below 50', () => {
  const at = (share: number, open?: { number: number; title: string }) => step('time', LIMITS.time.limit * share, open)
  assert.equal(at(0.49), null)
  const first = at(0.5)
  assert.deepEqual(first, { do: 'open', title: 'Free plan: time tables are open past 50%' })
  const open = { number: 7, title: first.title }
  assert.equal(at(0.79, open), null, 'one message per mark')
  const second = at(0.8, open)
  assert.equal(second.do, 'raise')
  assert.equal(at(0.96, { number: 7, title: second.title }).title, 'Free plan: time tables are open past 95%')
  assert.equal(at(0.6, { number: 7, title: second.title }), null, 'going down a little says nothing')
  assert.deepEqual(at(0.01, open), { do: 'close' })
})

test('the page shows the database only when it answered', () => {
  const days = perDay(account, ['2026-12-25', '2026-12-24'])
  assert.match(page(days, 12_000_000), /Database size \| 2\.4% \| 12 MB of 500 MB/)
  assert.doesNotMatch(page(days, null), /Database size/)
  assert.match(page(days, null), /Time tables are open \| 50\.8%/)
})
