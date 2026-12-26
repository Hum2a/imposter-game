/**
 * What visitors of the live site get: files kept the right time, and an address that is safe and paid for.
 *   npm run site:check                 everything
 *   npm run site:check -- --dist       also that the build in dist/ is the one being served
 *   npm run site:check -- --domain     only the address
 * SITE_COPY is a second address of the same build, for machines that Cloudflare's bot protection turns away.
 * Reads only. See docs/CACHING.md and docs/DOMAIN.md.
 */
import { resolveTxt } from 'node:dns/promises'
import { readFileSync } from 'node:fs'
import { connect } from 'node:tls'
import { pathToFileURL } from 'node:url'

const DOMAIN = 'imposter-game.site'
const DAY = 86_400_000

const maxAge = (value) => (/no-store|no-cache/.test(value) ? 0 : Number(/max-age=(\d+)/.exec(value)?.[1] ?? 0))

/** @typedef {{ status: number, type: string, cache: string }} Answer */
/** @param {{ page: Answer, asset: Answer, gone: Answer, worker: Answer }} got */
export function cacheProblems({ page, asset, gone, worker }) {
  return [
    (page.status !== 200 || maxAge(page.cache) > 0) && `The page is kept by browsers (${page.cache}), so a deploy reaches people late`,
    (asset.status !== 200 || !/javascript/.test(asset.type)) && `The page's own script does not load (${asset.status}, ${asset.type})`,
    maxAge(asset.cache) < 30_000_000 && `Built files are not kept for good (${asset.cache})`,
    gone.status !== 404 && `A script that is gone answers ${gone.status} ${gone.type} instead of 404`,
    maxAge(gone.cache) > 60 && `A script that is gone is remembered (${gone.cache})`,
    (!/javascript/.test(worker.type) || maxAge(worker.cache) > 0) && `The offline worker is wrong or kept by browsers (${worker.type}, ${worker.cache})`,
  ].filter(Boolean)
}

/** @param {{ paidUntil: Date | null, certificateUntil: Date, redirects: boolean, hsts: string, now: Date }} got */
export function domainProblems({ paidUntil, certificateUntil, redirects, hsts, now }) {
  const left = (date) => Math.floor((date.getTime() - now.getTime()) / DAY)
  return [
    !paidUntil && 'The registry did not say how long the address is paid for. Look at Namecheap if this comes back',
    paidUntil && left(paidUntil) < 45 && `The address runs out in ${left(paidUntil)} days (${paidUntil.toISOString().slice(0, 10)}). Renew it at Namecheap`,
    // Cloudflare renews by itself, about a month before.
    left(certificateUntil) < 10 && `The certificate runs out in ${left(certificateUntil)} days and has not renewed itself`,
    !redirects && 'http:// does not send people to https://',
    maxAge(hsts) < 31_536_000 && `Browsers are not told to stay on https (${hsts || 'no header'})`,
  ].filter(Boolean)
}

/** Did Cloudflare ask whether we are a person, in place of an answer? */
export const turnedAway = (res) => res.status === 403 && res.headers.get('cf-mitigated') === 'challenge'

const get = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15_000) })
const answer = async (url) => {
  const res = await get(url)
  return { status: res.status, type: res.headers.get('content-type') ?? '', cache: res.headers.get('cache-control') ?? '', text: await res.text() }
}

const certificateUntil = () =>
  new Promise((resolve, reject) => {
    const socket = connect({ host: DOMAIN, port: 443, servername: DOMAIN, timeout: 15_000 }, () => {
      resolve(new Date(socket.getPeerCertificate().valid_to))
      socket.destroy()
    })
    socket.on('error', reject)
    socket.on('timeout', () => socket.destroy(new Error('no answer')))
  })

/** Asks the registry of .site itself. */
async function paidUntilDate() {
  for (let tries = 0; tries < 3; tries++) {
    try {
      const { events } = await (await get(`https://rdap.radix.host/rdap/domain/${DOMAIN}`)).json()
      return events.find((e) => e.eventAction === 'expiration').eventDate
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }
  return null
}

const scriptIn = (html) => /\/assets\/[^"]+\.js/.exec(html)?.[0] ?? '/assets/none.js'

/** Cloudflare takes a moment to switch to a new build. Gives the last page it saw, the right one or not. */
export async function pageWith(built, look, tries = 13, pause = 5000) {
  for (let turn = 1; ; turn++) {
    const page = await look()
    if (!built || scriptIn(page.text) === built || turn === tries) return page
    await new Promise((resolve) => setTimeout(resolve, pause))
  }
}

const txt = (name) => resolveTxt(name).then((rows) => rows.map((r) => r.join('')), () => [])

async function main() {
  const front = await get(`https://${DOMAIN}/`)
  const copy = turnedAway(front) && process.env.SITE_COPY
  const site = copy || `https://${DOMAIN}`
  if (copy) console.log(`Note: bot protection turned this machine away, so it looked at ${copy}. Not checked: that http:// leads to https://`)
  const problems = []
  if (!process.argv.includes('--domain')) {
    const built = process.argv.includes('--dist') && scriptIn(readFileSync('dist/index.html', 'utf8'))
    const page = await pageWith(built, () => answer(`${site}/`))
    const script = scriptIn(page.text)
    // A new address each time, so that no copy made earlier can answer.
    const [asset, gone, worker] = await Promise.all([answer(site + script), answer(`${site}/assets/gone-${Date.now()}.js`), answer(`${site}/sw.js`)])
    problems.push(...cacheProblems({ page, asset, gone, worker }))
    if (built && built !== script) problems.push(`Visitors still get another build (${script}, not ${built})`)
  }
  const [paid, certificate, plain, secure, spf, dmarc] = await Promise.all([
    paidUntilDate(),
    certificateUntil(),
    get(`http://${DOMAIN}/`, { redirect: 'manual' }),
    get(`${site}/`),
    txt(DOMAIN),
    txt(`_dmarc.${DOMAIN}`),
  ])
  const paidUntil = paid ? new Date(paid) : null
  problems.push(
    ...domainProblems({ paidUntil, certificateUntil: certificate, redirects: (Boolean(copy) && turnedAway(plain)) || (plain.headers.get('location') ?? '').startsWith('https://'), hsts: secure.headers.get('strict-transport-security') ?? '', now: new Date() })
  )
  console.log(`Address paid until ${paidUntil?.toISOString().slice(0, 10) ?? 'unknown'}, certificate until ${certificate.toISOString().slice(0, 10)}`)
  if (!spf.some((r) => r.startsWith('v=spf1')) || !dmarc.some((r) => /p=reject/.test(r))) console.log('Note: anybody can send email that seems to come from this address (docs/DOMAIN.md)')
  problems.forEach((line) => console.log(`- ${line}`))
  console.log(problems.length ? `${problems.length} to fix` : 'All good')
  process.exitCode = problems.length ? 1 : 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
