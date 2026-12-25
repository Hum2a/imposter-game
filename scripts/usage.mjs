/**
 * How much of the free plans is used: today, and the last week (docs/USAGE.md).
 * `npm run usage` shows it. With --issues (the Usage workflow) it also opens, raises and closes GitHub issues.
 */
import { spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const MARKS = [95, 80, 50]

/** Free plan limits, read on 25 December 2026. Cloudflare's are for the whole account and start again at 00:00 UTC. */
export const LIMITS = {
  time: { name: 'Time tables are open', limit: 13_000, unit: 'GB-s' },
  requests: { name: 'Requests to tables', limit: 100_000, unit: '' },
  rows: { name: 'Rows tables save', limit: 100_000, unit: '' },
  worker: { name: 'Requests to all workers', limit: 100_000, unit: '' },
  tables: { name: 'Space tables take', limit: 5_000_000_000, unit: 'B', lasts: true },
  database: { name: 'Database size', limit: 500_000_000, unit: 'B', lasts: true },
}

const QUERY = `query($account: string!, $from: Date!) { viewer { accounts(filter: {accountTag: $account}) {
  periodic: durableObjectsPeriodicGroups(limit: 100, filter: {date_geq: $from}) { dimensions { date } sum { duration rowsWritten inboundWebsocketMsgCount } }
  objects: durableObjectsInvocationsAdaptiveGroups(limit: 100, filter: {date_geq: $from}) { dimensions { date } sum { requests } }
  workers: workersInvocationsAdaptive(limit: 100, filter: {date_geq: $from}) { dimensions { date } sum { requests } }
  pages: pagesFunctionsInvocationsAdaptiveGroups(limit: 100, filter: {date_geq: $from}) { dimensions { date } sum { requests } }
  stored: durableObjectsSqlStorageGroups(limit: 100, filter: {date_geq: $from}) { dimensions { date } max { storedBytes } }
} } }`

/** One entry a day, newest first. @param {any} account @param {string[]} dates */
export function perDay(account, dates) {
  const sum = (group, date, field, of = 'sum') => (account[group] ?? []).filter((g) => g.dimensions.date === date).reduce((n, g) => n + (g[of][field] ?? 0), 0)
  return dates.map((date) => ({
    date,
    time: sum('periodic', date, 'duration'),
    // Cloudflare counts 20 messages as one request.
    requests: sum('objects', date, 'requests') + sum('periodic', date, 'inboundWebsocketMsgCount') / 20,
    rows: sum('periodic', date, 'rowsWritten'),
    worker: sum('workers', date, 'requests') + sum('pages', date, 'requests'),
    tables: sum('stored', date, 'storedBytes', 'max'),
  }))
}

export const percent = (key, value) => (value / LIMITS[key].limit) * 100

/**
 * What to do with a limit's issue. The mark it stands at is in its title, so nothing else has to be remembered.
 * @param {string} key @param {number} value @param {{ number: number, title: string } | undefined} open
 */
export function step(key, value, open) {
  const used = percent(key, value)
  const mark = MARKS.find((m) => used >= m)
  const title = `Free plan: ${LIMITS[key].name.toLowerCase()} past ${mark}%`
  if (!mark) return open ? { do: 'close' } : null
  if (!open) return { do: 'open', title }
  const before = Number(/past (\d+)%$/.exec(open.title)?.[1] ?? 0)
  return mark > before ? { do: 'raise', title } : null
}

const amount = (key, value) => {
  const { limit, unit } = LIMITS[key]
  const say = (n) => (unit === 'B' ? `${Math.round(n / 1e6).toLocaleString('en-GB')} MB` : `${Math.round(n).toLocaleString('en-GB')}${unit && ` ${unit}`}`)
  return `${say(value)} of ${say(limit)}`
}

/** @param {ReturnType<typeof perDay>} days @param {number | null} database */
export function page(days, database) {
  const now = { ...days[0], ...(database !== null && { database }) }
  const keys = Object.keys(LIMITS).filter((k) => k in now)
  return [
    `### Free plan, ${now.date} so far (UTC)`,
    '| | Used | |\n|---|---|---|\n' + keys.map((k) => `| ${LIMITS[k].name} | ${percent(k, now[k]).toFixed(1)}% | ${amount(k, now[k])} |`).join('\n'),
    '### Days before',
    `| Day | ${keys.filter((k) => !LIMITS[k].lasts).map((k) => LIMITS[k].name).join(' | ')} |\n|---|${'---|'.repeat(keys.filter((k) => !LIMITS[k].lasts).length)}\n` +
      days.slice(1).map((d) => `| ${d.date} | ${keys.filter((k) => !LIMITS[k].lasts).map((k) => `${percent(k, d[k]).toFixed(1)}%`).join(' | ')} |`).join('\n'),
    'Cloudflare counts everything on the account, not only this game. Supabase traffic is not in here (docs/USAGE.md).',
  ].join('\n\n')
}

/** From the environment, or on your own computer from the wrangler login. Never printed. */
function token() {
  if (process.env.CLOUDFLARE_ANALYTICS_TOKEN) return process.env.CLOUDFLARE_ANALYTICS_TOKEN
  if (process.env.CI) throw new Error('Set the CLOUDFLARE_ANALYTICS_TOKEN secret (docs/USAGE.md)')
  const run = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'auth', 'token', '--json'], { encoding: 'utf8' })
  try {
    return JSON.parse(run.stdout).token
  } catch {
    throw new Error('Log in first: npx wrangler login')
  }
}

async function cloudflare(from) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID
  if (!account) throw new Error('Set CLOUDFLARE_ACCOUNT_ID (npx wrangler whoami)')
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query: QUERY, variables: { account, from } }),
    signal: AbortSignal.timeout(30_000),
  })
  const body = await res.json().catch(() => null)
  const found = body?.data?.viewer?.accounts?.[0]
  if (!found || body.errors?.length) throw new Error(`Cloudflare did not answer (${res.status}): ${body?.errors?.[0]?.message ?? 'no data'}`)
  return found
}

async function databaseBytes() {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = process.env
  if (!url || !key) return null
  const res = await fetch(`${url}/rest/v1/rpc/database_bytes`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`The database did not say how big it is (${res.status})`)
  return Number(await res.json())
}

function gh(...args) {
  const run = spawnSync('gh', args, { encoding: 'utf8' })
  if (run.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')}: ${run.stderr.trim()}`)
  return run.stdout
}

function issues(now, docs) {
  gh('label', 'create', 'usage', '--force', '--color', 'fbca04', '--description', 'Near a free plan limit. Opened and closed by the Usage workflow.')
  const open = JSON.parse(gh('issue', 'list', '--label', 'usage', '--state', 'open', '--json', 'number,title'))
  for (const key of Object.keys(LIMITS).filter((k) => k in now)) {
    const mine = open.find((i) => i.title.startsWith(`Free plan: ${LIMITS[key].name.toLowerCase()} past`))
    const next = step(key, now[key], mine)
    const text = `${amount(key, now[key])}, ${now.date} (UTC).\n\nWhat to do: ${docs}/USAGE.md#what-to-do`
    if (next?.do === 'open') gh('issue', 'create', '--label', 'usage', '--assignee', process.env.GITHUB_REPOSITORY_OWNER, '--title', next.title, '--body', text)
    if (next?.do === 'raise') {
      gh('issue', 'edit', String(mine.number), '--title', next.title)
      gh('issue', 'comment', String(mine.number), '--body', `${next.title}. ${text}`)
    }
    if (next?.do === 'close') gh('issue', 'close', String(mine.number), '--comment', `Back under ${MARKS.at(-1)}%.`)
  }
}

async function main() {
  const dates = Array.from({ length: 8 }, (_, i) => new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10))
  const [account, database] = await Promise.allSettled([cloudflare(dates.at(-1)), databaseBytes()])
  // One of them being out of reach must not hide the other.
  for (const r of [account, database]) if (r.status === 'rejected') (console.error(r.reason.message), (process.exitCode = 1))
  if (account.status === 'rejected') return
  const days = perDay(account.value, dates)
  const size = database.status === 'fulfilled' ? database.value : null
  const text = page(days, size)
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n')
  if (process.argv.includes('--issues')) issues({ ...days[0], ...(size !== null && { database: size }) }, process.env.DOCS)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main()
