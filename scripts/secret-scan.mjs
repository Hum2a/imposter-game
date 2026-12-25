/**
 * Looks for keys and passwords where they must never be. See docs/SECRETS.md.
 *   node scripts/secret-scan.mjs            every file in the repository
 *   node scripts/secret-scan.mjs --staged   what is about to be committed (.githooks/pre-commit)
 *   node scripts/secret-scan.mjs --history  every line ever committed
 *   node scripts/secret-scan.mjs --dist     the built website, where our own settings must not be either
 * It names the place and the kind, never the value.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const KINDS = [
  ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\s*[A-Za-z0-9+/]/g],
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{16,}/g],
  ['database address with a password', /\bpostgres(?:ql)?:\/\/[^\s:@/]+:(?!\[|<|\$|\*|%s|postgres@|password@|pass@)[^\s@'"`]{6,}@/gi],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/g],
  ['Discord bot token', /\b[MNO][A-Za-z\d_-]{23,27}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,40}\b/g],
  ['Cloudflare token', /\bcf(?:ut|at|k)_[A-Za-z0-9_-]{30,}/g],
  ['npm token', /\bnpm_[A-Za-z0-9]{36}\b/g],
  ['AWS key', /\bAKIA[0-9A-Z]{16}\b/g],
  ['Stripe key', /\b[sr]k_live_[A-Za-z0-9]{16,}/g],
  // SOMETHING_SECRET=longvalue, the way a settings file writes it.
  ['secret setting with a value', /^[+\s]*(?:export\s+)?[A-Z][A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSPHRASE|PRIVATE_KEY|SERVICE_ROLE_KEY)(?:_OLD)?\s*=\s*["']?(?=[^\s"']*\d)[A-Za-z0-9+/=_-]{20,}["']?\s*$/gm],
]
/** A Supabase key of the old kind says inside what it may do. */
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{20,}/g

/** @param {string} text @returns {{kind: string, line: number}[]} */
export function secretsIn(text) {
  const found = []
  const add = (kind, at) => found.push({ kind, line: text.slice(0, at).split('\n').length })
  for (const [kind, pattern] of KINDS) for (const m of text.matchAll(pattern)) add(kind, m.index)
  for (const m of text.matchAll(JWT)) {
    if (/"role"\s*:\s*"(?!anon")/.test(Buffer.from(m[1], 'base64url').toString('utf8'))) add('key with full access to the database', m.index)
  }
  return found
}

/** Files that hold settings may not be in the repository at all, whatever is in them. */
export const isSettingsFile = (file) => /(^|\/)(\.env(\..+)?|\.dev\.vars(\..+)?)$/.test(file) && !file.endsWith('.example')

/** The secrets this computer knows, by the names marked secret in docs/INFRA.md. */
export function ourSecrets(env, infra = readFileSync('docs/INFRA.md', 'utf8')) {
  const names = infra.split('\n').filter((l) => l.startsWith('|') && /secret\*\*/i.test(l))
    .flatMap((l) => [...l.split('|')[1].matchAll(/`([A-Z0-9_]+)`/g)].map((m) => m[1])).filter((n) => !/_ID$/.test(n))
  return names.flatMap((name) => ((env[name] ?? '').trim().length >= 12 ? [[name, env[name].trim()]] : []))
}

/** @param {string} dir @param {Record<string, string | undefined>} env @returns {string[]} */
export function scanFolder(dir, env) {
  const ours = ourSecrets(env)
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(path.join(dir, f)).isFile()).flatMap((f) => {
    const text = readFileSync(path.join(dir, f), 'latin1')
    return [...secretsIn(text).map((s) => `${dir}/${f}: ${s.kind}`), ...ours.filter(([, value]) => text.includes(value)).map(([name]) => `${dir}/${f}: the value of ${name}`)]
  })
}

function main() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 29 })
  const [mode] = process.argv.slice(2)
  let found = []
  if (mode === '--dist') found = scanFolder('dist', process.env)
  else if (mode === '--history') {
    let commit = ''
    let file = ''
    for (const line of git('log', '--all', '-p', '-U0', '--no-color', '--format=commit %H').split('\n')) {
      if (line.startsWith('commit ')) commit = line.slice(7, 14)
      else if (line.startsWith('+++ b/')) {
        file = line.slice(6)
        if (isSettingsFile(file)) found.push(`${commit} ${file}: a settings file`)
      } else if (line.startsWith('+')) for (const s of secretsIn(line)) found.push(`${commit} ${file}: ${s.kind}`)
    }
  } else {
    const staged = mode === '--staged'
    const files = git(...(staged ? ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'] : ['ls-files', '-z'])).split('\0').filter(Boolean)
    for (const file of files) {
      if (isSettingsFile(file)) found.push(`${file}: a settings file`)
      const text = staged ? git('show', `:${file}`) : readFileSync(file, 'utf8')
      for (const s of secretsIn(text)) found.push(`${file}:${s.line}: ${s.kind}`)
    }
  }
  for (const line of new Set(found)) console.error(line)
  if (found.length) {
    console.error('\nTake it out. If it was ever pushed, change it first: docs/SECRETS.md.')
    process.exit(1)
  }
  console.log('No secrets found.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main()
