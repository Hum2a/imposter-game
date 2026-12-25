/**
 * Plays the part of a player arriving: opens the website, asks the workers, and sits down at a test table.
 * Used by `.github/workflows/uptime.yml` (docs/UPTIME.md).
 *
 *   SITE=https://… PARTY=host TOKEN_URL=https://… node scripts/probe.mjs
 */
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Sitting down takes longer than this three times in a row: that counts as down. */
export const JOIN_LIMIT_MS = 3_000
export const TRIES = 3
const GIVE_UP_MS = 15_000

/** @param {string} url @param {string} who */
const get = (url, who) =>
  fetch(url, { signal: AbortSignal.timeout(GIVE_UP_MS) }).catch(() => {
    throw new Error(`${who} does not answer`)
  })

/** @param {string} host */
const secure = (host) => !/^(localhost|127\.0\.0\.1)(:|$)/.test(host)

/** The page loads, and it was built to talk to this game server. @param {string} site @param {string} party @param {string} [copy] */
export async function checkSite(site, party, copy) {
  let res = await get(site, 'The website')
  // Cloudflare's bot protection stops a machine like this one, not a player. The same build has a second address without it.
  if (copy && res.status === 403 && res.headers.get('cf-mitigated') === 'challenge') {
    await res.body?.cancel()
    console.log('Cloudflare asked the probe to prove it is a person, so it looked at the copy.')
    res = await get(copy, 'The website’s copy')
  }
  const page = await res.text()
  if (!res.ok || !page.includes('id="root"')) throw new Error(`The website answers ${res.status}`)
  if (!(res.headers.get('content-security-policy') ?? '').includes(party)) throw new Error('The website is built for another game server')
}

/** @param {string} party */
export async function checkServer(party) {
  const res = await get(`${secure(party) ? 'https' : 'http'}://${party}/status`, 'The game server')
  if (!res.ok || (await res.json()).ok !== true) throw new Error(`The game server answers ${res.status}`)
}

/** It only takes POST, so any answer that is not a crash will do. @param {string} url */
export async function checkSignIn(url) {
  const res = await get(url, 'The sign-in worker')
  await res.body?.cancel()
  if (res.status >= 500) throw new Error(`The sign-in worker answers ${res.status}`)
}

/** Milliseconds from opening the connection to being seated. @param {string} party @param {string} site */
export function sitDown(party, site) {
  return new Promise((resolve, reject) => {
    const id = `probe-${crypto.randomUUID()}`
    const began = performance.now()
    const ws = new WebSocket(`${secure(party) ? 'wss' : 'ws'}://${party}/parties/main/uptime-probe`, { headers: { Origin: new URL(site).origin } })
    const stop = (done, value) => {
      clearTimeout(timer)
      ws.onclose = null
      ws.close()
      done(value)
    }
    const timer = setTimeout(() => stop(reject, new Error('Nobody gave the probe a seat in time')), GIVE_UP_MS)
    ws.onopen = () => ws.send(JSON.stringify({ type: 'JOIN', userId: id, name: 'Probe', avatar: '', seatKey: crypto.randomUUID(), protocol: 1_000 }))
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.type === 'ERROR') stop(reject, new Error(`The table refused the probe: ${m.code}`))
      else if (m.viewerId === id && m.players?.[id]) stop(resolve, Math.round(performance.now() - began))
    }
    ws.onerror = () => stop(reject, new Error('The probe could not connect to a table'))
    ws.onclose = () => stop(reject, new Error('The table hung up on the probe'))
  })
}

/** @param {{ site: string, party: string, tokenUrl?: string, copy?: string }} where @returns {Promise<{ joinMs: number | null, problems: string[] }>} */
export async function probe({ site, party, tokenUrl, copy }) {
  let joinMs = null
  const checks = [
    checkSite(site, party, copy),
    checkServer(party),
    ...(tokenUrl ? [checkSignIn(tokenUrl)] : []),
    sitDown(party, site).then((ms) => {
      joinMs = ms
      if (ms > JOIN_LIMIT_MS) throw new Error(`Sitting down took ${(ms / 1000).toFixed(1)} s`)
    }),
  ]
  const results = await Promise.allSettled(checks)
  return { joinMs, problems: results.flatMap((r) => (r.status === 'rejected' ? [String(r.reason?.message ?? r.reason)] : [])) }
}

async function main() {
  const { SITE, SITE_COPY, PARTY, TOKEN_URL, GITHUB_OUTPUT } = process.env
  if (!SITE || !PARTY) throw new Error('Set SITE and PARTY.')
  const where = { site: SITE, party: PARTY.trim().replace(/^\w+:\/\//, '').replace(/\/$/, ''), tokenUrl: TOKEN_URL?.trim(), copy: SITE_COPY }
  let result
  for (let i = 0; i < TRIES; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 20_000))
    result = await probe(where)
    if (result.problems.length === 0) break
    console.log(`Try ${i + 1}: ${result.problems.join('. ')}`)
  }
  const up = result.problems.length === 0
  console.log(up ? `Up. Sat down in ${result.joinMs} ms.` : 'Down.')
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `up=${up}\nproblems=${result.problems.join('. ')}\n`)
  else if (!up) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main()
