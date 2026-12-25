import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'

import { checkSite, probe } from '../scripts/probe.mjs'
import { report } from '../scripts/uptime-report.mjs'

test('a month is counted from how long the issues were open', () => {
  const now = new Date('2027-02-01T09:23:00Z')
  const issue = (createdAt: string, closedAt: string | null) => ({ createdAt, closedAt })
  const quiet = report([issue('2026-11-01T00:00:00Z', '2026-11-02T00:00:00Z'), issue('2027-02-01T01:00:00Z', null)], now)
  assert.equal(quiet.title, 'Uptime in January 2027: 100.00%')
  assert.match(quiet.body, /Down for 0 minutes in 0 spells.*allows 223\./)

  const one = report([issue('2026-12-31T23:00:00Z', '2027-01-01T01:00:00Z')], now)
  assert.match(one.body, /Down for 60 minutes in 1 spell\./, 'only the part inside the month')
  assert.match(one.body, /163 minutes of the allowance were left/)

  const bad = report([issue('2027-01-10T00:00:00Z', '2027-01-10T04:00:00Z'), issue('2027-01-10T01:00:00Z', '2027-01-10T02:00:00Z')], now)
  assert.match(bad.body, /Down for 240 minutes/, 'the same hours are not counted twice')
  assert.match(bad.body, /17 minutes too many/)
})

test('a page built for another server, a broken worker and a missing table are each named', async (t) => {
  const servers: Server[] = []
  const serve = async (handler: Parameters<typeof createServer>[1]) => {
    const server = createServer(handler)
    servers.push(server)
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    return `127.0.0.1:${(server.address() as AddressInfo).port}`
  }
  t.after(() => servers.forEach((s) => s.close()))
  const site = await serve((_, res) => res.setHeader('Content-Security-Policy', 'connect-src wss://other.example').end('<div id="root"></div>'))
  const party = await serve((_, res) => res.writeHead(503).end())
  const { joinMs, problems } = await probe({ site: `http://${site}`, party, tokenUrl: `http://${party}` })
  assert.equal(joinMs, null)
  assert.deepEqual(problems, [
    'The website is built for another game server',
    'The game server answers 503',
    'The sign-in worker answers 503',
    'The probe could not connect to a table',
  ])
})

test('a check for robots at the main address is not an outage, but a plain refusal is', async (t) => {
  const servers: Server[] = []
  const serve = async (handler: Parameters<typeof createServer>[1]) => {
    const server = createServer(handler)
    servers.push(server)
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  }
  t.after(() => servers.forEach((s) => s.close()))
  const wall = await serve((_, res) => res.writeHead(403, { 'cf-mitigated': 'challenge' }).end())
  const refusal = await serve((_, res) => res.writeHead(403).end())
  const copy = await serve((_, res) => res.setHeader('Content-Security-Policy', 'connect-src wss://party.example').end('<div id="root"></div>'))
  await checkSite(wall, 'party.example', copy)
  await assert.rejects(checkSite(wall, 'party.example', refusal), /answers 403/)
  await assert.rejects(checkSite(refusal, 'party.example', copy), /answers 403/)
})
