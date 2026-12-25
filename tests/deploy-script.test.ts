import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const plan = (vars: Record<string, string>) => {
  const { PATH, SystemRoot } = process.env
  const run = spawnSync(process.execPath, ['scripts/deploy.mjs', 'all', '--dry-run'], {
    encoding: 'utf8',
    env: { PATH, SystemRoot, DEPLOY_FROM_ENV: 'true', DISCORD_CLIENT_SECRET: 'hush-1', ROUND_RESULT_SECRET: 'hush-2', ...vars } as NodeJS.ProcessEnv,
  })
  return { status: run.status, text: run.stdout + run.stderr, commands: run.stdout.split('\n').filter((line) => line.startsWith('[dry-run]')) }
}
const STAGING = { DEPLOY_TARGET: 'staging', OAUTH_WORKER_NAME: 'oauth-staging', PARTY_WORKER_NAME: 'party-staging', CF_PAGES_PROJECT_NAME: 'game-staging' }

test('a staging deploy never touches a live worker, secrets included', () => {
  const { status, commands } = plan(STAGING)
  assert.equal(status, 0)
  assert.ok(commands.filter((line) => line.includes('secret put')).length >= 2)
  for (const line of commands) assert.match(line, /(oauth|party|game)-staging\b/, line)
})

test('a staging deploy with a live name is refused before anything runs', () => {
  for (const key of ['OAUTH_WORKER_NAME', 'PARTY_WORKER_NAME', 'CF_PAGES_PROJECT_NAME']) {
    const { status, commands } = plan({ ...STAGING, [key]: '' })
    assert.equal(status, 1, key)
    assert.deepEqual(commands, [])
  }
})

test('a normal deploy uses the live names, and never prints a secret', () => {
  const { status, text, commands } = plan({ CF_PAGES_PROJECT_NAME: 'imposter-game' })
  assert.equal(status, 0)
  assert.ok(commands.some((line) => line.includes('--name imposter-party')) && commands.some((line) => line.includes('--name imposter-discord-oauth')))
  assert.doesNotMatch(text, /hush/)
})

test('staging has the same settings as production', () => {
  const names = (file: string) => [...readFileSync(file, 'utf8').matchAll(/^(?:# ?)?([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]).sort()
  assert.deepEqual(names('.env.deploy.staging.example'), names('.env.deploy.example'))
})
