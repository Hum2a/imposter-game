#!/usr/bin/env node
/**
 * Deploy orchestration: Discord OAuth Worker, PartyServer worker, Cloudflare Pages.
 *
 * In GitHub Actions `DEPLOY_FROM_ENV=true` reads the environment instead of a file.
 * Reads `.env.deploy` from the repo root (override with `DEPLOY_ENV_FILE`, e.g. `.env.deploy.staging`).
 * Requires `wrangler login` once (or `CLOUDFLARE_API_TOKEN`). Humza has more than one
 * Cloudflare account, so set `CLOUDFLARE_ACCOUNT_ID` in `.env.deploy`. The script passes
 * it through on every wrangler call so deploy does not stop to ask which account.
 *
 * Usage: node scripts/deploy.mjs <command>
 *   all     — oauth worker → party worker → pages (recommended order)
 *   worker  — push Discord secrets + wrangler deploy -c wrangler.worker.toml
 *   party   — wrangler deploy -c wrangler.party.toml (JOIN_* / filter vars + JOIN_JWT_SECRET)
 *   pages   — Vite build from .env.deploy, then wrangler pages deploy
 *   sync    — only push OAuth Worker secrets (no deploys)
 *   preview — a pull request's own party worker and Pages address (docs/PREVIEWS.md)
 *
 * Add --dry-run to print what would run, without the secret values, and change nothing.
 */

import { existsSync, readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { scanFolder } from './secret-scan.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

/** Avoid `npx` on Windows (spawn ENOENT); run local CLIs with `node` + entry file. */
const wranglerCli = resolve(root, 'node_modules/wrangler/bin/wrangler.js')

/** OAuth worker. Root `wrangler.toml` stays Pages-only (Wrangler 4+). */
const wranglerWorkerConfig = ['-c', 'wrangler.worker.toml']
/** PartyServer Durable Object worker. */
const partyWorkerConfig = ['-c', 'wrangler.party.toml']

const dryRun = process.argv.includes('--dry-run')

/** Names in the config files. A staging file must use others, or it would replace the live workers. */
const LIVE = { oauth: 'imposter-discord-oauth', party: 'imposter-party', pages: 'imposter-game' }

/** @param {Record<string, string>} vars */
const workerNames = (vars) => ({
  oauth: vars.OAUTH_WORKER_NAME?.trim() || LIVE.oauth,
  party: (vars.PARTY_WORKER_NAME || vars.PARTYKIT_DEPLOY_NAME || '').trim() || LIVE.party,
  pages: vars.CF_PAGES_PROJECT_NAME?.trim() || LIVE.pages,
})

/** @param {string} file @param {Record<string, string>} vars */
function refuseMixedNames(file, vars) {
  const names = workerNames(vars)
  const shared = Object.keys(LIVE).filter((part) => names[part] === LIVE[part])
  const staging = /staging/i.test(file) || vars.DEPLOY_TARGET === 'staging'
  if (staging && shared.length > 0) {
    console.error(`[deploy] This is a staging deploy, but it would replace the live ${shared.map((part) => LIVE[part]).join(', ')}.`)
    console.error('[deploy] Set OAUTH_WORKER_NAME, PARTY_WORKER_NAME and CF_PAGES_PROJECT_NAME to names of their own.')
    process.exit(1)
  }
}

/** @type {Record<string, string>} */
let deployVars = {}

/**
 * Wrangler prompts for an account when a login can see more than one.
 * `.env.deploy` wins over an inherited shell value.
 * @param {NodeJS.ProcessEnv} base
 */
function wranglerEnv(base) {
  const env = { ...base }
  const account = deployVars.CLOUDFLARE_ACCOUNT_ID?.trim()
  if (account) env.CLOUDFLARE_ACCOUNT_ID = account
  const token = deployVars.CLOUDFLARE_API_TOKEN?.trim()
  if (token) env.CLOUDFLARE_API_TOKEN = token
  return env
}

function assertCli(path, hint) {
  if (!existsSync(path)) {
    console.error(`[deploy] Missing CLI: ${path}`)
    console.error(`[deploy] ${hint}`)
    process.exit(1)
  }
}

/** @param {string} content */
function parseEnvFile(content) {
  /** @type {Record<string, string>} */
  const out = {}
  for (let line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"')
    }
    out[key] = val
  }
  return out
}

function loadDeployEnv() {
  // GitHub Actions passes repo secrets as environment variables. Unset ones arrive empty.
  if (process.env.DEPLOY_FROM_ENV === 'true') {
    const vars = Object.fromEntries(
      Object.entries(process.env).filter(([, value]) => value?.trim())
    )
    return { file: 'environment', vars }
  }
  const file = process.env.DEPLOY_ENV_FILE || resolve(root, '.env.deploy')
  if (!existsSync(file)) {
    console.error(`[deploy] Missing ${file}`)
    console.error('[deploy] Copy .env.deploy.example → .env.deploy and fill in values.')
    process.exit(1)
  }
  const vars = parseEnvFile(readFileSync(file, 'utf8'))
  return { file, vars }
}

/**
 * Vite client embed vars: remove from inherited `process.env` first, then apply `.env.deploy`.
 * Otherwise a developer shell with e.g. `VITE_PARTYKIT_HOST=localhost:1999` can override
 * production values missing from the file and ship the wrong host.
 */
const VITE_CLIENT_EMBED_KEYS = [
  'VITE_PARTYKIT_HOST',
  'VITE_DISCORD_CLIENT_ID',
  'VITE_DISCORD_TOKEN_URL',
  'VITE_DISCORD_MOCK',
  'VITE_USE_PARTY_JWT',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'VITE_PLAUSIBLE_DOMAIN',
  'VITE_PLAUSIBLE_SCRIPT_URL',
]

/** Merge deploy vars into process.env for `vite build` (Pages only). */
function withDeployEnv(vars) {
  const env = { ...process.env }
  for (const k of VITE_CLIENT_EMBED_KEYS) {
    delete env[k]
  }
  return { ...env, ...vars }
}

/** True if Vite will bake a Supabase client (same rules as `src/lib/supabase-client.ts`). */
function deployEnvHasSupabase(vars) {
  const url = vars.VITE_SUPABASE_URL?.trim()
  const key =
    vars.VITE_SUPABASE_ANON_KEY?.trim() ||
    vars.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() ||
    vars.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  return Boolean(url && key)
}

/**
 * Run local wrangler (stdin for `secret put`).
 * @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, stdin?: string }} [opts]
 */
/**
 * @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, stdin?: string, capture?: boolean }} [opts]
 * @returns {string}
 */
function runWrangler(args, opts = {}) {
  if (dryRun) {
    console.log(`[dry-run] wrangler ${args.join(' ')}`)
    return ''
  }
  assertCli(wranglerCli, 'Run: npm install (repo root)')
  const cwd = opts.cwd ?? root
  const env = wranglerEnv(opts.env ?? process.env)
  const capture = opts.capture === true
  const r = spawnSync(process.execPath, [wranglerCli, ...args], {
    cwd,
    env,
    encoding: 'utf-8',
    stdio: capture || opts.stdin != null ? ['pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'] : 'inherit',
    input: opts.stdin != null ? opts.stdin : undefined,
  })
  if (capture) {
    if (r.stdout) process.stdout.write(r.stdout)
    if (r.stderr) process.stderr.write(r.stderr)
  }
  if (r.error) throw r.error
  if (r.status !== 0 && r.status !== null) process.exit(r.status)
  return `${r.stdout ?? ''}\n${r.stderr ?? ''}`
}

/**
 * @param {string} name
 * @param {string | undefined | null} value
 * @param {string[]} [configArgs]
 */
function wranglerSecretPut(name, value, configArgs = wranglerWorkerConfig) {
  if (value === undefined || value === null || value === '') {
    console.warn(`[deploy] Skipping empty Worker secret: ${name}`)
    return
  }
  const configLabel = configArgs.includes('wrangler.party.toml') ? 'party worker' : 'oauth worker'
  console.log(`[deploy] wrangler secret put ${name} (${configLabel})`)
  const worker = workerNames(deployVars)[configArgs.includes('wrangler.party.toml') ? 'party' : 'oauth']
  runWrangler([...configArgs, 'secret', 'put', name, '--name', worker], { cwd: root, stdin: value })
}

/** @param {string} output */
function workersDevHost(output) {
  const m = output.match(/https:\/\/([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)/i)
  return m ? m[1] : ''
}

function cmdSync(vars) {
  console.log('[deploy] Sync Worker secrets only')
  wranglerSecretPut('DISCORD_CLIENT_ID', vars.DISCORD_CLIENT_ID ?? vars.VITE_DISCORD_CLIENT_ID)
  wranglerSecretPut('DISCORD_CLIENT_SECRET', vars.DISCORD_CLIENT_SECRET)
  wranglerSecretPut('DISCORD_PUBLIC_KEY', vars.DISCORD_PUBLIC_KEY)
  wranglerSecretPut('PARTYKIT_JWT_SECRET', vars.PARTYKIT_JWT_SECRET)
  console.log('[deploy] sync done')
}

function cmdWorker(vars) {
  cmdSync(vars)
  const deployArgs = ['deploy', '--name', workerNames(vars).oauth]
  if (vars.DISCORD_REDIRECT_URI && vars.DISCORD_REDIRECT_URI.trim() !== '') {
    deployArgs.push('--var', `DISCORD_REDIRECT_URI:${vars.DISCORD_REDIRECT_URI}`)
  }
  console.log('[deploy] wrangler deploy (token worker)')
  runWrangler([...wranglerWorkerConfig, ...deployArgs], { cwd: root })
  console.log('[deploy] worker done')
}

/**
 * When the file still points at hosted PartyKit (shut down) or is blank, bake the
 * worker hostname this deploy just printed.
 * @param {Record<string, string>} vars
 * @param {string} host
 */
function maybeAdoptPartyHost(vars, host) {
  if (!host) return
  const current = (vars.VITE_PARTYKIT_HOST ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
  const placeholder =
    !current || current.endsWith('.partykit.dev') || current.includes('YOUR_SUBDOMAIN')
  if (placeholder) {
    console.log(
      `[deploy] VITE_PARTYKIT_HOST was ${current || 'empty'}; Pages build will use ${host}`
    )
    vars.VITE_PARTYKIT_HOST = host
    return
  }
  console.log(`[deploy] Pages build keeps VITE_PARTYKIT_HOST=${current}`)
  console.log(`[deploy] Party worker is https://${host}`)
}

/** @param {Record<string, string>} vars */
function cmdParty(vars) {
  const joinVerify = vars.JOIN_VERIFY ?? 'false'
  const wordProfanity = vars.WORD_PROFANITY_FILTER ?? 'false'
  const joinJwtRequired = vars.JOIN_JWT_REQUIRED ?? 'false'
  const joinJwtSecret = (vars.JOIN_JWT_SECRET || vars.PARTYKIT_JWT_SECRET || '').trim()
  const roundResultSecret = (vars.ROUND_RESULT_SECRET || '').trim()
  const allowedWebOrigins = vars.ALLOWED_WEB_ORIGINS ?? ''
  const allowDiscordActivityOrigins = vars.ALLOW_DISCORD_ACTIVITY_ORIGINS ?? 'true'
  const workerName = workerNames(vars).party

  const args = [
    'deploy',
    ...partyWorkerConfig,
    '--var',
    `JOIN_VERIFY:${joinVerify}`,
    '--var',
    `WORD_PROFANITY_FILTER:${wordProfanity}`,
    '--var',
    `JOIN_JWT_REQUIRED:${joinJwtRequired}`,
    '--var',
    `ALLOWED_WEB_ORIGINS:${allowedWebOrigins}`,
    '--var',
    `ALLOW_DISCORD_ACTIVITY_ORIGINS:${allowDiscordActivityOrigins}`,
  ]
  const release = spawnSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim()
  if (release) args.push('--var', `RELEASE:${release}`)
  const clientId = (vars.DISCORD_CLIENT_ID || vars.VITE_DISCORD_CLIENT_ID || '').trim()
  if (clientId) args.push('--var', `DISCORD_CLIENT_ID:${clientId}`)
  // For the anonymous totals (docs/FUNNEL.md). Both are public values. Left out of wrangler.party.toml so local games never count.
  const supabaseUrl = vars.VITE_SUPABASE_URL?.trim()
  const supabaseKey = (vars.VITE_SUPABASE_PUBLISHABLE_KEY || vars.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY || '').trim()
  if (supabaseUrl && supabaseKey) {
    args.push('--var', `SUPABASE_URL:${supabaseUrl}`, '--var', `SUPABASE_PUBLISHABLE_KEY:${supabaseKey}`)
  }
  args.push('--name', workerName)
  console.log(
    `[deploy] party worker (JOIN_VERIFY=${joinVerify}, WORD_PROFANITY_FILTER=${wordProfanity}, JOIN_JWT_REQUIRED=${joinJwtRequired}, ALLOWED_WEB_ORIGINS=${allowedWebOrigins ? '[set]' : '[empty]'})`
  )
  let output = runWrangler(args, { cwd: root, capture: true })
  const oldJwtSecret = (vars.JOIN_JWT_SECRET_OLD || '').trim()
  if (joinJwtSecret || roundResultSecret) {
    // Secret upload redeploys from wrangler.party.toml and can drop `--var` overrides.
    // Put the secret, then deploy once more so the flags from .env.deploy win.
    if (joinJwtSecret) wranglerSecretPut('JOIN_JWT_SECRET', joinJwtSecret, partyWorkerConfig)
    if (oldJwtSecret) wranglerSecretPut('JOIN_JWT_SECRET_OLD', oldJwtSecret, partyWorkerConfig)
    if (roundResultSecret) {
      wranglerSecretPut('ROUND_RESULT_SECRET', roundResultSecret, partyWorkerConfig)
    }
    output = runWrangler(args, { cwd: root, capture: true })
  }
  const host = workersDevHost(output)
  if (host) {
    console.log(`[deploy] party worker host: ${host}`)
    console.log(`[deploy] Discord URL mapping: prefix /party → ${host}`)
  } else {
    console.warn(
      '[deploy] Could not parse a workers.dev host from wrangler output. Set VITE_PARTYKIT_HOST in .env.deploy to the party worker hostname (no https://).'
    )
  }
  console.log('[deploy] party worker done')
  return host
}

function cmdPages(vars) {
  const project = vars.CF_PAGES_PROJECT_NAME?.trim()
  if (!project) {
    console.error('[deploy] CF_PAGES_PROJECT_NAME is required in .env.deploy for Pages deploy.')
    process.exit(1)
  }
  const env = withDeployEnv(vars)
  console.log('[deploy] npm run build (VITE_* from .env.deploy)')
  console.log(
    deployEnvHasSupabase(vars)
      ? '[deploy] Supabase: URL + client key present → will be embedded in the bundle'
      : '[deploy] Supabase: not configured in this env file → cloud profile/history/lists disabled in build (add VITE_SUPABASE_URL + one key; mirror in Cloudflare Pages if builds run from Git)'
  )
  const pk = vars.VITE_PARTYKIT_HOST?.trim()
  console.log(
    pk
      ? `[deploy] Party host for bundle: ${pk.replace(/^https?:\/\//i, '')} (hostname only; scheme stripped if present)`
      : '[deploy] Party host missing in .env.deploy → client will show “game server not configured” (workers.dev hostname, no https://)'
  )
  const build = dryRun ? { status: 0 } : spawnSync('npm', ['run', 'build'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (build.error) throw build.error
  if (build.status !== 0 && build.status !== null) process.exit(build.status)

  if (!dryRun) {
    const leaked = scanFolder(resolve(root, 'dist'), { ...process.env, ...vars })
    if (leaked.length) {
      console.error(`[deploy] Stopped. The website would show a secret (docs/SECRETS.md):\n${leaked.join('\n')}`)
      process.exit(1)
    }
  }

  const branch = vars.CF_PAGES_BRANCH?.trim()
  const pagesArgs = ['pages', 'deploy', 'dist', '--project-name', project]
  if (branch) {
    pagesArgs.push('--branch', branch)
    console.log(`[deploy] wrangler pages deploy dist → ${project} (branch=${branch})`)
  } else {
    console.log(`[deploy] wrangler pages deploy dist → ${project}`)
  }
  runWrangler(pagesArgs, { cwd: root, env })
  console.log('[deploy] pages done')
}

function cmdAll(vars) {
  cmdWorker(vars)
  const host = cmdParty(vars)
  maybeAdoptPartyHost(vars, host)
  cmdPages(vars)
  console.log('[deploy] all targets finished.')
}

/**
 * A pull request's copy. It gets no secrets and no database, and may only use names made for it.
 * @param {Record<string, string>} vars
 */
function cmdPreview(vars) {
  const pr = /^imposter-party-pr-(\d+)$/.exec(vars.PARTY_WORKER_NAME ?? '')?.[1]
  if (!pr || vars.CF_PAGES_BRANCH !== `pr-${pr}`) {
    console.error('[deploy] A preview needs PARTY_WORKER_NAME=imposter-party-pr-<number> and CF_PAGES_BRANCH=pr-<number>.')
    process.exit(1)
  }
  const { CF_PAGES_PROJECT_NAME, CF_PAGES_BRANCH, PARTY_WORKER_NAME, VITE_DISCORD_CLIENT_ID } = vars
  const own = { CF_PAGES_PROJECT_NAME, CF_PAGES_BRANCH, PARTY_WORKER_NAME, VITE_DISCORD_CLIENT_ID: VITE_DISCORD_CLIENT_ID ?? '' }
  maybeAdoptPartyHost(own, cmdParty(own))
  cmdPages(own)
}

const commands = {
  preview: cmdPreview,
  sync: cmdSync,
  worker: cmdWorker,
  party: cmdParty,
  partykit: cmdParty,
  pages: cmdPages,
  all: cmdAll,
}

const cmd = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'all'
if (!commands[cmd]) {
  console.error(`[deploy] Unknown command: ${cmd}`)
  console.error(`[deploy] Use: ${Object.keys(commands).join(', ')}`)
  process.exit(1)
}

const { file, vars } = loadDeployEnv()
deployVars = vars
refuseMixedNames(file, vars)
commands[cmd](vars)
