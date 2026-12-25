/**
 * Removes the preview game servers of pull requests that are closed, lost the label, or were quiet for 7 days.
 * Only ever touches workers called imposter-party-pr-<number>. Run by .github/workflows/preview.yml.
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const QUIET_MS = 7 * 24 * 60 * 60 * 1000

/** @param {string[]} workers @param {{ number: number, updatedAt: string, labels: { name: string }[] }[]} open */
export function finished(workers, open, now = Date.now()) {
  const wanted = new Set(open.filter((pr) => pr.labels.some((l) => l.name === 'preview') && now - Date.parse(pr.updatedAt) < QUIET_MS).map((pr) => `imposter-party-pr-${pr.number}`))
  return workers.filter((name) => /^imposter-party-pr-\d+$/.test(name) && !wanted.has(name))
}

async function main() {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts`, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`Cloudflare answered ${res.status}`)
  const workers = (await res.json()).result.map((w) => w.id)
  const open = JSON.parse(execFileSync('gh', ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'number,updatedAt,labels'], { encoding: 'utf8' }))
  for (const name of finished(workers, open)) {
    console.log(`Removing ${name}`)
    execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'delete', name, '--force', '-c', 'wrangler.party.toml'], { stdio: 'inherit' })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main()
