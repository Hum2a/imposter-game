/**
 * Are the packages safe? (docs/DEPENDENCIES.md)
 *   npm run packages:check
 * Known holes in what players get or the server runs, and whether npm really signed what is installed.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * @param {{vulnerabilities?: Record<string, {via: (string | {url: string, title: string, severity: string})[]}>}} report
 * @param {{id: string, until: string, why: string}[]} accepted
 * @param {string} today
 */
export function problemsIn(report, accepted, today) {
  const holes = new Map()
  for (const [name, v] of Object.entries(report.vulnerabilities ?? {})) {
    for (const via of v.via) if (typeof via === 'object' && /^(high|critical)$/.test(via.severity)) holes.set(via.url.split('/').pop(), `${name}: ${via.title} (${via.severity})`)
  }
  return [...holes].flatMap(([id, what]) => {
    const known = accepted.find((a) => a.id === id)
    if (!known) return [`${id} ${what}`]
    return known.until < today ? [`${id} ${what}: accepted only until ${known.until}. Look again.`] : []
  })
}

function npm(args, cwd) {
  for (let turn = 1; ; turn++) {
    const { stdout, stderr, status } = spawnSync('npm', args, { cwd, encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 1 << 28 })
    const failed = !stdout || /"error"\s*:|ECONNRESET|ETIMEDOUT|503|502/.test(`${stdout.slice(0, 300)}${stderr}`)
    if (!failed || turn === 3) return { stdout: stdout ?? '', stderr: stderr ?? '', status, failed }
  }
}

function main() {
  const accepted = JSON.parse(readFileSync('.github/accepted-holes.json', 'utf8'))
  const today = new Date().toISOString().slice(0, 10)
  let bad = false
  for (const dir of ['.', 'server']) {
    const audit = npm(['audit', '--omit=dev', '--json'], dir)
    const problems = audit.failed ? ['npm did not answer.'] : problemsIn(JSON.parse(audit.stdout), accepted, today)
    const signed = npm(['audit', 'signatures'], dir)
    if (signed.status !== 0) problems.push(`signatures: ${`${signed.stdout}${signed.stderr}`.trim().split('\n').slice(-5).join(' ')}`)
    console.log(`${dir === '.' ? 'site' : dir}: ${problems.length ? 'NOT OK' : 'ok'}. ${signed.stdout.match(/\d+ packages? ha\S+ verified registry signatures?/)?.[0] ?? ''}`)
    for (const p of problems) console.error(`  ${p}`)
    bad ||= problems.length > 0
  }
  process.exit(bad ? 1 : 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main()
