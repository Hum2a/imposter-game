/**
 * Fails when the front page or the game gets slow on a phone. Build first, then: node scripts/speed-check.mjs
 * Checks how much each page downloads (exact), Lighthouse speed on a simulated mid-range phone (best of three),
 * and Lighthouse's marks for accessibility and for being found in a search.
 * The limits sit a little above today's numbers. Raise one only on purpose, and say why in the pull request.
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const LIGHTHOUSE = 'lighthouse@12.8.2'
// The game runs without its server here, so its main content is the "can't connect" notice. Real tables show sooner.
const PAGES = [
  { name: 'Front page', path: '/', kb: { script: 172, stylesheet: 22, font: 70, image: 30 }, score: 88, lcp: 3000, tbt: 300, cls: 0.05 },
  { name: 'Game', path: '/play', kb: { script: 295, stylesheet: 22, font: 70, image: 30 }, score: 75, lcp: 4500, tbt: 400, cls: 0.05 },
]
const RUNS = 3
// Green is 90 and up. These pages have full marks today.
const FOUND = ['/', '/how-to-play', '/daily', '/about']
const GREEN = 95

const problems = []
const check = (page, what, value, limit, unit = '') => {
  const ok = value <= limit
  console.log(`  ${ok ? 'ok  ' : 'OVER'} ${what}: ${value}${unit} (limit ${limit}${unit})`)
  if (!ok) problems.push(`${page}: ${what} is ${value}${unit}, limit ${limit}${unit}`)
}

const server = await preview({ preview: { port: 5197, strictPort: true }, logLevel: 'error' })
const base = 'http://localhost:5197'
const out = mkdtempSync(path.join(tmpdir(), 'imposter-speed-'))

async function lighthouse(url, n, only = 'performance', triesLeft = 1) {
  const file = path.join(out, `${n}.json`)
  // Not spawnSync: this same process serves the page.
  const run = spawn(
    `npx --yes ${LIGHTHOUSE} ${url} --only-categories=${only} --output=json --output-path="${file}" --quiet --chrome-flags="--headless=new --no-sandbox"`,
    { shell: true, stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, CHROME_PATH: chromium.executablePath() } }
  )
  let said = ''
  run.stderr.on('data', (d) => (said += d))
  await new Promise((resolve) => run.once('close', resolve))
  // On Windows it can fail to delete its own temporary folder after the report is written.
  try {
    const report = JSON.parse(readFileSync(file, 'utf8'))
    if (!report.runtimeError && Object.values(report.categories).every((c) => c.score !== null)) return report
  } catch {
    /* reported below */
  }
  // A browser tab can crash on a busy computer. That says nothing about the page, so try once more.
  if (triesLeft > 0) return lighthouse(url, `${n}-again`, only, triesLeft - 1)
  throw new Error(`Lighthouse did not finish: ${said.slice(-500)}`)
}

try {
  for (const [i, page] of PAGES.entries()) {
    const reports = []
    for (let n = 0; n < RUNS; n++) reports.push(await lighthouse(base + page.path, `${i}-${n}`))
    const best = reports.sort((a, b) => b.categories.performance.score - a.categories.performance.score)[0]
    const ms = (id) => Math.round(best.audits[id].numericValue)
    console.log(`${page.name}: ${Math.round(best.categories.performance.score * 100)} of 100`)
    const sizes = Object.fromEntries(best.audits['resource-summary'].details.items.map((x) => [x.resourceType, x.transferSize]))
    for (const [kind, limit] of Object.entries(page.kb)) check(page.name, `${kind} download`, Math.round((sizes[kind] ?? 0) / 1024), limit, ' KB')
    check(page.name, 'main content appears', ms('largest-contentful-paint'), page.lcp, ' ms')
    check(page.name, 'page is blocked', ms('total-blocking-time'), page.tbt, ' ms')
    check(page.name, 'layout jumps', Math.round(best.audits['cumulative-layout-shift'].numericValue * 1000) / 1000, page.cls)
    // Of every run, not only the best: a jump that depends on timing shows in some and not in others.
    for (const [n, report] of reports.entries())
      for (const { node, score, subItems } of report.audits['layout-shifts']?.details?.items ?? [])
        console.log(`       moved in run ${n + 1}: ${score.toFixed(3)} ${node?.selector ?? 'something'} "${(node?.nodeLabel ?? '').slice(0, 60)}" ${JSON.stringify(node?.boundingRect ?? {})} ${(subItems?.items ?? []).map((i) => i.cause ?? i.extra?.value ?? '').join(', ')}`)
    // Lower is worse, so compare what is missing from 100.
    check(page.name, 'points short of 100', 100 - Math.round(best.categories.performance.score * 100), 100 - page.score)
  }
  // These marks don't depend on speed, so the pages can go two at a time.
  for (let i = 0; i < FOUND.length; i += 2) {
    await Promise.all(
      FOUND.slice(i, i + 2).map(async (at, n) => {
        const { categories } = await lighthouse(base + at, `found-${i + n}`, 'accessibility,seo')
        for (const c of Object.values(categories)) {
          const mark = Math.round(c.score * 100)
          console.log(`  ${mark >= GREEN ? 'ok  ' : 'LOW '} ${at} ${c.title}: ${mark} of 100 (at least ${GREEN})`)
          if (mark < GREEN) problems.push(`${at}: ${c.title} is ${mark} of 100, at least ${GREEN}`)
        }
      })
    )
  }
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve))
  rmSync(out, { recursive: true, force: true })
}
for (const p of problems) console.log(process.env.CI ? `::error::${p}` : p)
process.exit(problems.length ? 1 : 0)
