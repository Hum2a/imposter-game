import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compare, needs, readEnv } from '../scripts/infra-check.mjs'

const filesIn = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('node_modules'))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
const map = readFileSync('docs/INFRA.md', 'utf8')

test('the map lists every setting the code reads, and every setting a deploy takes', () => {
  const read = [
    ...['src', 'server/src', 'workers'].flatMap(filesIn).flatMap((text) => [...text.matchAll(/\benv\.([A-Z][A-Z0-9_]{3,})\b/g)].map((m) => m[1]!)),
    ...[...readFileSync('.env.deploy.example', 'utf8').matchAll(/^(?:# ?)?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]!),
    ...readdirSync('.github/workflows').flatMap((f) => [...readFileSync(`.github/workflows/${f}`, 'utf8').matchAll(/secrets\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1]!)),
  ]
  const missing = [...new Set(read)].filter((name) => !map.includes(`\`${name}\``) && name !== 'PROD' && name !== 'GITHUB_TOKEN')
  assert.deepEqual(missing, [])
})

test('the map lists every binding and worker name in the config files', () => {
  const party = readFileSync('wrangler.party.toml', 'utf8')
  const names = [...party.matchAll(/name = "([\w-]+)", class_name = "(\w+)"/g)].flatMap((m) => [m[1]!, m[2]!])
  assert.equal(names.length, 6)
  for (const name of [...names, 'Door', 'imposter-party', 'imposter-discord-oauth']) assert.ok(map.includes(`\`${name}\``), name)
})

test('comparing production and staging names what is off, never a value', () => {
  const live = readEnv('A=1\nPARTY_WORKER_NAME=imposter-party\nJOIN_VERIFY="false"\nDISCORD_CLIENT_SECRET=hush\n# B=2\nEMPTY=')
  const staging = readEnv('PARTY_WORKER_NAME=imposter-party\r\nJOIN_VERIFY=true\r\nDISCORD_CLIENT_SECRET=other\r\nNEW=1')
  const found = compare(live, staging)
  assert.deepEqual(found, ['A is set in production only', 'JOIN_VERIFY differs', 'NEW is set in staging only', 'PARTY_WORKER_NAME is the same in both. Staging needs its own'])
  assert.doesNotMatch(found.join(), /hush|other/)
  assert.deepEqual(needs({ ROUND_RESULT_SECRET: 'x' }).party, ['ROUND_RESULT_SECRET'])
})
