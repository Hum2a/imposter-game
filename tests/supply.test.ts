import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { problemsIn } from '../scripts/packages-check.mjs'
import { isSettingsFile, ourSecrets, scanFolder, secretsIn } from '../scripts/secret-scan.mjs'
import { due } from '../scripts/secrets-due.mjs'
import { notices, packageFolder } from '../vite-plugin-notices.ts'
import { toy } from '../vite-plugin-toy.ts'

const read = (file: string) => readFileSync(file, 'utf8')
type Lock = Record<string, { resolved?: string; integrity?: string; dev?: boolean; license?: string; inBundle?: boolean; link?: boolean }>
const lock = (file: string) => Object.entries((JSON.parse(read(file)) as { packages: Lock }).packages).filter(([name]) => name)
const jwt = (role: string) => ['{"alg":"HS256","typ":"JWT"}', `{"iss":"supabase","role":"${role}"}`, 'x'.repeat(32)].map((p) => Buffer.from(p).toString('base64url')).join('.')

// Put together here, so this file does not look like a leak itself.
const long = 'a1B2'.repeat(9)
const LEAKS: Record<string, string> = {
  'private key': `-----BEGIN ${''}PRIVATE KEY-----\nMIIE`,
  'Supabase secret key': `sb_${''}secret_${long}`,
  'database address with a password': `postgresql://postgres.abc:${'hunter2x'}${'@'}aws-0.pooler.supabase.com:5432/postgres`,
  'GitHub token': `gh${''}p_${long}`,
  'Discord bot token': `M${'a'.repeat(24)}.Gabcde.${'b'.repeat(30)}`,
  'Cloudflare token': `cf${''}ut_${long}`,
  'secret setting with a value': `ROUND_RESULT_${''}SECRET=${long}`,
  'key with full access to the database': jwt('service_role'),
}

test('the scanner knows a secret when it sees one, and says the line', () => {
  for (const [kind, text] of Object.entries(LEAKS)) assert.deepEqual(secretsIn(`one\ntwo\n${text}\n`), [{ kind, line: 3 }], kind)
  for (const fine of [jwt('anon'), `sb_publishable_${long}`, 'ROUND_RESULT_SECRET=', 'JOIN_JWT_SECRET=<32 random characters or more>', 'const SECRET = "test-secret"', 'postgres://user:[YOUR-PASSWORD]@host/db', 'postgresql://postgres:postgres@127.0.0.1/postgres']) {
    assert.deepEqual(secretsIn(fine), [], fine)
  }
  assert.deepEqual(['.env', '.env.deploy', 'server/.dev.vars', '.env.example', 'src/vite-env.d.ts'].map(isSettingsFile), [true, true, true, false, false])
})

test('a built site that holds one of our own secrets is stopped, without showing it', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'dist-'))
  try {
    const env = { DISCORD_CLIENT_SECRET: 'plain-looking-words', DISCORD_CLIENT_ID: '123456789012345678', VITE_SUPABASE_URL: 'https://abc.supabase.co' }
    assert.deepEqual(ourSecrets(env).map(([name]) => name), ['DISCORD_CLIENT_SECRET'])
    writeFileSync(path.join(dir, 'a.js'), `x="${env.DISCORD_CLIENT_ID}${env.VITE_SUPABASE_URL}"`)
    assert.deepEqual(scanFolder(dir, env), [])
    writeFileSync(path.join(dir, 'b.js'), `x="${env.DISCORD_CLIENT_SECRET}"`)
    assert.deepEqual(scanFolder(dir, env), [`${dir}/b.js: the value of DISCORD_CLIENT_SECRET`])
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('every secret has an owner, a home and a date, and a late one is noticed', () => {
  const guide = read('docs/SECRETS.md')
  for (const line of read('docs/INFRA.md').split('\n').filter((l) => l.startsWith('|') && /secret\*\*/i.test(l))) {
    for (const [, name] of line.split('|')[1]!.matchAll(/`([A-Z0-9_]+)`/g)) if (!name!.endsWith('_ID')) assert.ok(guide.includes(`\`${name}\``), `${name} is missing in docs/SECRETS.md`)
  }
  assert.deepEqual(due(guide, '2026-12-25'), [])
  assert.deepEqual(due(guide, '2027-07-01').length, 2)
})

test('packages come only from npm, with a fingerprint, and players get only licences we know', () => {
  const known = new Set(['MIT', 'ISC', 'Apache-2.0', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Unlicense', 'OFL-1.1', 'MIT OR Apache-2.0'])
  for (const file of ['package-lock.json', 'server/package-lock.json']) {
    for (const [name, p] of lock(file)) {
      if (!p.inBundle) assert.ok(p.integrity && p.resolved?.startsWith('https://registry.npmjs.org/'), `${file}: ${name}`)
      if (!p.dev) assert.ok(known.has(p.license ?? ''), `${name} has licence ${p.license}: read it, then docs/LICENCES.md`)
    }
  }
  for (const file of readdirSync('.github/workflows')) assert.doesNotMatch(read(`.github/workflows/${file}`), /npm (?:install|i) |uses: (?!actions\/|\.\/)|npx (?:--yes )?supabase@\d+ /, file)
})

test('a hole in a package fails unless it is accepted, and only until its date', () => {
  const report = { vulnerabilities: { zod: { via: [{ url: 'https://github.com/advisories/GHSA-1', title: 'Slow', severity: 'high' }] }, kit: { via: ['zod'] }, small: { via: [{ url: 'x/GHSA-2', title: 'Meh', severity: 'low' }] } } }
  const accepted = [{ id: 'GHSA-1', until: '2027-01-31', why: 'x' }]
  assert.deepEqual(problemsIn(report, [], '2027-01-01'), ['GHSA-1 zod: Slow (high)'])
  assert.deepEqual(problemsIn(report, accepted, '2027-01-31'), [])
  assert.match(problemsIn(report, accepted, '2027-02-01')[0]!, /Look again/)
  for (const a of JSON.parse(read('.github/accepted-holes.json')) as { until: string; why: string }[]) assert.ok(/^\d{4}-\d\d-\d\d$/.test(a.until) && a.why.length > 20)
})

test('copied components say where they are from and are listed with their licence', () => {
  const guide = read('docs/LICENCES.md')
  for (const file of readdirSync('src/components/ui')) assert.ok(guide.includes(`\`${file.replace('.tsx', '')}\``), `${file} is missing in docs/LICENCES.md`)
  for (const [, names, licence] of guide.matchAll(/\| \[(?:React Bits|Magic UI)\][^|]*\| ([^|]*) in[^|]*\| \[[^\]]*\]\(\.\.\/([^)]*)\)/g)) {
    for (const [, name] of names!.matchAll(/`([\w-]+)`/g)) {
      const file = [`src/components/${name}.tsx`, `src/components/ui/${name}.tsx`].find((f) => { try { return read(f) } catch { return false } })
      assert.ok(file && read(file).split('\n')[0]!.includes(licence!), `${name} should name ${licence} on its first line`)
    }
  }
  const text = notices([packageFolder(path.resolve('node_modules/react/index.js'))!, path.resolve('node_modules/@fontsource/courier-prime')])
  for (const part of ['Commons Clause', 'Magic UI', 'react 19', 'Meta Platforms', 'courier-prime', 'SIL OPEN FONT LICENSE']) assert.ok(text.includes(part), part)
})

test("the About page's toy is locked in and brings only itself", async () => {
  const { frame, still } = await toy()
  assert.equal(frame.sandbox, 'allow-scripts')
  assert.notEqual(still, frame.srcDoc)
  assert.ok(frame.srcDoc.length + still.length < 25_000)
})
