/**
 * Plays round after round for hours, on this computer, and fails if the page or the game server keeps growing.
 *
 *   node scripts/soak.mjs [minutes=30] [folder=soak-report]
 *
 * One real browser and four bots, on its own game server with throwaway storage. The report and the numbers are
 * rewritten after every sample, so a run that is cut short still says something. docs/MEMORY.md
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, openSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const PARTY = 1995
const SITE = 5195
const BOTS = 4
const SAMPLE_MS = 60_000
/** The start fetches code and fills caches, so growth is counted from here. */
const WARM_UP = 5
/** How much the last tenth of the run may be above the first tenth after the warm-up. */
const MORE = { heapMB: 3, nodes: 300, detached: 80, listeners: 30, canvases: 1, sockets: 0, sounds: 0, intervals: 1, urls: 0, serverMB: 60 }

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

/** What grew more than it may. Middles of many samples, so one odd minute does not decide. */
export function drift(samples, more = MORE) {
  const steady = samples.slice(WARM_UP)
  const part = Math.max(3, Math.floor(steady.length / 10))
  if (steady.length < part * 2) return null
  return Object.entries(more).map(([what, limit]) => {
    const [first, last] = [steady.slice(0, part), steady.slice(-part)].map((s) => middle(s.map((x) => x[what] ?? 0)))
    return { what, first, last, limit, ok: last - first <= limit }
  })
}

/** Memory and processor time of whatever listens on this port. */
function serverUse(port) {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('powershell', ['-NoProfile', '-Command', `$p = Get-Process -Id (Get-NetTCPConnection -LocalPort ${port} -State Listen)[0].OwningProcess; "$($p.WorkingSet64) $($p.CPU)"`], { encoding: 'utf8' })
      const [bytes, cpu] = out.trim().split(' ').map(Number)
      return { serverMB: Math.round(bytes / 1024 / 1024), serverCpu: Math.round(cpu) }
    }
    const pid = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).trim().split('\n')[0]
    return { serverMB: Math.round(Number(execFileSync('ps', ['-o', 'rss=', '-p', pid], { encoding: 'utf8' })) / 1024), serverCpu: 0 }
  } catch {
    return { serverMB: 0, serverCpu: 0 }
  }
}

function report(folder, samples, rounds, problems) {
  const columns = Object.keys(samples[0] ?? {})
  writeFileSync(path.join(folder, 'samples.csv'), [columns.join(','), ...samples.map((s) => columns.map((c) => s[c]).join(','))].join('\n') + '\n')
  const found = drift(samples)
  const rows = found?.map((d) => `| ${d.what} | ${d.first} | ${d.last} | ${d.limit} | ${d.ok ? 'ok' : '**grew**'} |`) ?? ['| too few samples yet | | | | |']
  writeFileSync(path.join(folder, 'report.md'), [`# Long run`, '', `${samples.at(-1)?.minute ?? 0} minutes, ${rounds} rounds, ${problems.length} problems.`, '', '| | Start | End | May grow by | |', '|---|---|---|---|---|', ...rows, '', ...problems.map((p) => `- ${p}`), ''].join('\n'))
  return found
}

async function soak(minutes, folder) {
  const { chromium } = await import('@playwright/test')
  const { build, preview } = await import('vite')
  const { held, watchLeaks } = await import('../e2e/leaks.ts')
  mkdirSync(folder, { recursive: true })
  const away = mkdtempSync(path.join(tmpdir(), 'imposter-soak-'))
  Object.assign(process.env, { VITE_DISCORD_MOCK: '1', VITE_DISCORD_CLIENT_ID: '0', VITE_PARTYKIT_HOST: `127.0.0.1:${PARTY}`, VITE_DISCORD_TOKEN_URL: 'https://example.com/api/token' })
  const outDir = path.join(away, 'site')
  await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
  const site = await preview({ logLevel: 'error', build: { outDir }, preview: { port: SITE, strictPort: true } })
  const serverLog = openSync(path.join(folder, 'server.log'), 'w')
  const worker = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '-c', 'wrangler.party.toml', '--port', String(PARTY), '--ip', '127.0.0.1', '--inspector-port', '0', '--persist-to', path.join(away, 'storage')], { stdio: ['ignore', serverLog, serverLog], detached: process.platform !== 'win32' })
  const problems = []
  const samples = []
  let rounds = 0
  let browser
  try {
    for (let i = 0; ; i++) {
      const up = await new Promise((r) => { const s = net.connect(PARTY, '127.0.0.1'); s.once('connect', () => (s.destroy(), r(true))); s.once('error', () => r(false)) })
      if (up) break
      if (i > 240) throw new Error('the game server did not start')
      await new Promise((r) => setTimeout(r, 250))
    }
    browser = await chromium.launch()
    const page = await browser.newPage()
    page.on('pageerror', (e) => problems.push(`the page broke: ${e.message}`))
    page.on('crash', () => problems.push('the tab died'))
    // What went over the line last, so a rare problem can be explained afterwards.
    const line = []
    const note = (way, text) => {
      let said = text
      try {
        const m = JSON.parse(text)
        said = m.phase ? `${m.phase}, ${Object.keys(m.players ?? {}).length} players` : text.slice(0, 200)
      } catch {
        // A knock, not JSON.
      }
      line.push(`${new Date().toISOString().slice(11, 23)} ${way} ${said}`)
      if (line.length > 80) line.shift()
    }
    page.on('websocket', (ws) => {
      note('opened', ws.url())
      ws.on('framesent', (f) => note('sent', String(f.payload)))
      ws.on('framereceived', (f) => note('got', String(f.payload)))
      ws.on('close', () => note('closed', ws.url()))
    })
    const cdp = await watchLeaks(page)
    await page.addInitScript((room) => {
      sessionStorage.setItem('imposter-mock-room', room)
      localStorage.setItem('i18nextLng', 'en')
      localStorage.setItem('imposter_sound', JSON.stringify({ on: true }))
    }, `soak-${Date.now()}`)
    await page.goto(`http://localhost:${SITE}/play`)
    const button = (name) => page.getByRole('button', { name })
    await button(/^Start game/i).waitFor({ timeout: 120_000 })
    for (let n = 0; n < BOTS; n++) {
      await button('Add a bot').click()
      await page.getByText(`Players (${n + 2})`).waitFor()
    }
    /** From any part of a round. The clock moves the parts that have no way out. */
    const toLobby = async () => {
      for (let i = 0; i < 60; i++) {
        if (await button(/^Start game/i).isVisible()) return
        if (await button(/^Back to lobby/).isVisible()) await button(/^Back to lobby/).click()
        else if (await button('End match').isVisible()) {
          await button('End match').click()
          await page.getByRole('alertdialog').getByRole('button', { name: 'End match' }).click()
        }
        await page.waitForTimeout(1000)
      }
      throw new Error('no way back to the lobby')
    }
    const began = Date.now()
    let next = began
    while (Date.now() - began < minutes * 60_000 && problems.length < 5) {
      try {
        await button(/^Start game/i).click()
        await page.getByRole('textbox', { name: 'Clue word' }).fill(['thing', 'quiet', 'round', 'sunny'][rounds % 4])
        await button('Submit clue').click()
        await page.getByText('Everyone’s clues').waitFor({ timeout: 60_000 })
        await page.getByRole('button', { name: 'Call vote', exact: true }).click()
        await page.getByRole('radio', { name: /\(bot\) to vote for/ }).first().click()
        await button(/^Confirm vote/).click()
        // A vote with no winner goes back to clues, and the last guess has a clock.
        await button(/^Back to lobby/).waitFor({ timeout: 45_000 }).catch(() => {})
        await toLobby()
        rounds += 1
      } catch (e) {
        problems.push(`round ${rounds + 1}: ${String(e.message).split('\n').slice(0, 3).join(' ')}`)
        await page.screenshot({ path: path.join(folder, `stuck-${problems.length}.png`) }).catch(() => {})
        writeFileSync(path.join(folder, `stuck-${problems.length}.txt`), line.join('\n'))
        await page.reload()
        await toLobby().catch((again) => problems.push(`could not start again: ${String(again.message).split('\n')[0]}`))
      }
      if (Date.now() >= next) {
        next = Date.now() + SAMPLE_MS
        const { metrics } = await cdp.send('Performance.getMetrics')
        samples.push({ minute: Math.round((Date.now() - began) / 60_000), rounds, ...(await held(cdp)), pageCpu: Math.round(metrics.find((m) => m.name === 'TaskDuration')?.value ?? 0), ...serverUse(PARTY) })
        report(folder, samples, rounds, problems)
      }
    }
  } finally {
    await browser?.close()
    await site.close()
    if (process.platform === 'win32') await new Promise((r) => spawn('taskkill', ['/pid', String(worker.pid), '/T', '/F'], { stdio: 'ignore' }).once('exit', r))
    else process.kill(-worker.pid, 'SIGKILL')
    rmSync(away, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  }
  const found = report(folder, samples, rounds, problems)
  const grew = found?.filter((d) => !d.ok).map((d) => `${d.what}: ${d.first} to ${d.last}`) ?? []
  console.log(`${rounds} rounds. ${[...grew, ...problems].join('; ') || (found ? 'Nothing grew.' : 'Too short to judge.')} See ${folder}/report.md`)
  if (grew.length || problems.length) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await soak(Number(process.argv[2] ?? 30), path.resolve(process.argv[3] ?? 'soak-report'))
  process.exit()
}
