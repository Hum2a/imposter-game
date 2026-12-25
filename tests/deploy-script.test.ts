import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { finished } from '../scripts/clean-previews.mjs'

const plan = (vars: Record<string, string>, command = 'all') => {
  const { PATH, SystemRoot } = process.env
  const run = spawnSync(process.execPath, ['scripts/deploy.mjs', command, '--dry-run'], {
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

const preview = (vars: Record<string, string>) => plan({ CF_PAGES_PROJECT_NAME: 'imposter-game', ...vars }, 'preview')

test('a preview only uses names made for its pull request, and gets no secrets or database', () => {
  const { status, commands } = preview({
    PARTY_WORKER_NAME: 'imposter-party-pr-7',
    CF_PAGES_BRANCH: 'pr-7',
    VITE_SUPABASE_URL: 'https://real.example',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'k',
  })
  assert.equal(status, 0)
  assert.equal(commands.length, 2)
  assert.match(commands[0]!, /--name imposter-party-pr-7$/)
  assert.match(commands[1]!, /--branch pr-7$/)
  assert.doesNotMatch(commands.join(), /secret put|SUPABASE/)
})

test('a preview with a live name or branch is refused', () => {
  for (const vars of [
    { PARTY_WORKER_NAME: 'imposter-party', CF_PAGES_BRANCH: 'pr-7' },
    { PARTY_WORKER_NAME: 'imposter-party-pr-7', CF_PAGES_BRANCH: 'master' },
    { PARTY_WORKER_NAME: 'imposter-party-pr-7' } as Record<string, string>,
  ]) {
    const { status, commands } = preview(vars as Record<string, string>)
    assert.equal(status, 1)
    assert.deepEqual(commands, [])
  }
})

test('cleaning up only removes previews nobody needs', () => {
  const now = Date.parse('2026-12-25T12:00:00Z')
  const pr = (number: number, updatedAt: string, label = 'preview') => ({ number, updatedAt, labels: [{ name: label }] })
  const workers = ['imposter-party', 'imposter-party-staging', 'imposter-discord-oauth', ...[1, 2, 3, 4].map((n) => `imposter-party-pr-${n}`)]
  const open = [pr(1, '2026-12-24T00:00:00Z'), pr(2, '2026-12-01T00:00:00Z'), pr(3, '2026-12-25T00:00:00Z', 'other')]
  assert.deepEqual(finished(workers, open, now), ['imposter-party-pr-2', 'imposter-party-pr-3', 'imposter-party-pr-4'])
})

test('settings are written NAME:value, or Wrangler makes a setting with the wrong name and no value', () => {
  const { commands } = plan({
    CF_PAGES_PROJECT_NAME: 'imposter-game',
    DISCORD_REDIRECT_URI: 'https://example.com/',
    ALLOWED_WEB_ORIGINS: 'https://example.com',
    VITE_SUPABASE_URL: 'https://db.example.com',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'public',
  })
  const settings = commands.flatMap((line) => [...line.matchAll(/--var (\S+)/g)].map((m) => m[1]!))
  assert.ok(settings.includes('ALLOWED_WEB_ORIGINS:https://example.com') && settings.includes('DISCORD_REDIRECT_URI:https://example.com/'))
  assert.deepEqual(settings.filter((s) => !/^[A-Z_]+:/.test(s)), [])
})
