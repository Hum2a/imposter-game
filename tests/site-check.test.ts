import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error plain JavaScript
import { cacheProblems, domainProblems, pageWith, turnedAway } from '../scripts/site-check.mjs'

const good = {
  page: { status: 200, type: 'text/html', cache: 'public, max-age=0, must-revalidate' },
  asset: { status: 200, type: 'application/javascript', cache: 'public, max-age=31536000, immutable' },
  gone: { status: 404, type: 'text/html', cache: 'no-store' },
  worker: { status: 200, type: 'application/javascript', cache: 'no-cache' },
}

test('a well-kept site has no caching problems, and the site of December 2026 had four', () => {
  assert.deepEqual(cacheProblems(good), [])
  const kept = 'public, max-age=14400, must-revalidate'
  const before = {
    page: good.page,
    asset: { ...good.asset, cache: kept },
    gone: { status: 200, type: 'text/html', cache: kept },
    worker: { status: 200, type: 'text/html', cache: kept },
  }
  assert.equal(cacheProblems(before).length, 4)
})

test('renewal is asked for in time, and a silent registry never passes for a paid address', () => {
  const now = new Date('2027-02-01T00:00:00Z')
  const fine = { paidUntil: new Date('2027-04-06'), certificateUntil: new Date('2027-02-27'), redirects: true, hsts: 'max-age=31536000', now }
  assert.deepEqual(domainProblems(fine), [])
  assert.equal(domainProblems({ ...fine, paidUntil: null }).length, 1)
  assert.match(domainProblems({ ...fine, paidUntil: new Date('2027-03-01') })[0], /28 days/)
  assert.equal(domainProblems({ ...fine, certificateUntil: new Date('2027-02-05'), redirects: false, hsts: '' }).length, 3)
})

test('only a question from the bot protection counts as turned away', () => {
  const said = (status: number, headers = {}) => turnedAway(new Response('', { status, headers }))
  assert.equal(said(403, { 'cf-mitigated': 'challenge' }), true)
  assert.equal(said(403), false)
  assert.equal(said(200), false)
  assert.equal(said(503, { 'cf-mitigated': 'challenge' }), false)
})

test('waits for the new build, but not for ever', async () => {
  const page = (name: string) => ({ text: `<script src="/assets/${name}.js">` })
  const visits = (...names: string[]) => {
    let seen = 0
    return { look: async () => page(names[Math.min(seen++, names.length - 1)]!), count: () => seen }
  }
  const late = visits('old', 'old', 'new')
  assert.deepEqual(await pageWith('/assets/new.js', late.look, 5, 0), page('new'))
  assert.equal(late.count(), 3)
  const never = visits('old')
  assert.deepEqual(await pageWith('/assets/new.js', never.look, 5, 0), page('old'))
  assert.equal(never.count(), 5)
  const any = visits('old')
  await pageWith(false, any.look, 5, 0)
  assert.equal(any.count(), 1)
})
