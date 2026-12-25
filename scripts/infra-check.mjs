/**
 * Compares production with staging, and both with the secrets really on their workers.
 * Reads only, and prints names, never values: npm run infra:check
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Must not be shared: staging would write into the live game. */
export const OWN = ['CF_PAGES_PROJECT_NAME', 'PARTY_WORKER_NAME', 'OAUTH_WORKER_NAME', 'VITE_PARTYKIT_HOST', 'VITE_DISCORD_TOKEN_URL', 'VITE_SUPABASE_URL', 'ROUND_RESULT_SECRET']
/** Differ without it meaning anything. */
const PERSONAL = /^(CLOUDFLARE_|DISCORD_|VITE_DISCORD_CLIENT_ID|VITE_SUPABASE_|JOIN_JWT_SECRET|PARTYKIT_JWT_SECRET|DEPLOY_TARGET|VITE_PLAUSIBLE)/

/** @param {string} text @returns {Record<string, string>} */
export const readEnv = (text) =>
  Object.fromEntries(
    text
      .split(/\r?\n/)
      .map((line) => /^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line))
      .filter((m) => m && m[2])
      .map((m) => [m[1], m[2].replace(/^(["'])(.*)\1$/, '$2')])
  )

/** @param {Record<string, string>} live @param {Record<string, string>} staging */
export function compare(live, staging) {
  const names = [...new Set([...Object.keys(live), ...Object.keys(staging)])].sort()
  return names.flatMap((name) => {
    if (!(name in live)) return name === 'DEPLOY_TARGET' || OWN.includes(name) ? [] : [`${name} is set in staging only`]
    if (!(name in staging)) return [`${name} is set in production only`]
    if (OWN.includes(name)) return live[name] === staging[name] ? [`${name} is the same in both. Staging needs its own`] : []
    return live[name] !== staging[name] && !PERSONAL.test(name) ? [`${name} differs`] : []
  })
}

/** Secrets each worker needs, by the settings that ask for them. */
export const needs = (vars) => ({
  party: [vars.ROUND_RESULT_SECRET && 'ROUND_RESULT_SECRET', (vars.JOIN_JWT_REQUIRED === 'true' || vars.JOIN_JWT_SECRET) && 'JOIN_JWT_SECRET'].filter(Boolean),
  oauth: ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', vars.DISCORD_PUBLIC_KEY && 'DISCORD_PUBLIC_KEY', vars.PARTYKIT_JWT_SECRET && 'PARTYKIT_JWT_SECRET'].filter(Boolean),
})

function secretsOn(worker, config, vars) {
  const run = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'secret', 'list', '-c', config, '--name', worker], {
    encoding: 'utf8',
    env: { ...process.env, ...(vars.CLOUDFLARE_ACCOUNT_ID && { CLOUDFLARE_ACCOUNT_ID: vars.CLOUDFLARE_ACCOUNT_ID }), WRANGLER_HIDE_BANNER: 'true' },
  })
  if (run.status !== 0) return null
  return [...run.stdout.matchAll(/"name":\s*"([^"]+)"/g)].map((m) => m[1])
}

function main() {
  const files = { production: '.env.deploy', staging: '.env.deploy.staging' }
  const found = Object.entries(files).filter(([where, file]) => existsSync(file) || (console.log(`${where}: no ${file}, skipped`), false))
  const vars = Object.fromEntries(found.map(([where, file]) => [where, readEnv(readFileSync(file, 'utf8'))]))
  let problems = 0
  const say = (line) => (problems++, console.log(`- ${line}`))
  if (vars.production && vars.staging) {
    console.log('Production and staging:')
    compare(vars.production, vars.staging).forEach(say)
  }
  for (const [where] of found) {
    const v = vars[where]
    const workers = { party: [v.PARTY_WORKER_NAME || 'imposter-party', 'wrangler.party.toml'], oauth: [v.OAUTH_WORKER_NAME || 'imposter-discord-oauth', 'wrangler.worker.toml'] }
    for (const [part, [name, config]] of Object.entries(workers)) {
      const on = secretsOn(name, config, v)
      console.log(`${where}, ${name}:`)
      if (!on) say('could not be read. Is it deployed, and is CLOUDFLARE_ACCOUNT_ID right?')
      else needs(v)[part].filter((secret) => !on.includes(secret)).forEach((secret) => say(`${secret} is missing on the worker`))
    }
  }
  console.log(problems ? `${problems} to look at.` : 'Nothing to look at.')
  process.exitCode = problems ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main()
