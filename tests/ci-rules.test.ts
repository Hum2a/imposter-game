import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { missingFrom } from '../scripts/check-pr-text.mjs'

const ci = readFileSync('.github/workflows/ci.yml', 'utf8')

test('a test tagged @flaky names its ticket', () => {
  for (const file of readdirSync('e2e').filter((f) => f.endsWith('.spec.ts'))) {
    for (const line of readFileSync(`e2e/${file}`, 'utf8').split('\n')) {
      if (line.includes('@flaky')) assert.match(line, /@flaky [A-Z]+-\d+/, `${file}: ${line.trim()}`)
    }
  }
})

test('CI runs a Node the project supports, from one place', () => {
  const major = Number(readFileSync('.nvmrc', 'utf8'))
  const { engines } = JSON.parse(readFileSync('package.json', 'utf8')) as { engines: { node: string } }
  assert.ok(engines.node.includes(`^${major}.`), `${major} is not in ${engines.node}`)
  for (const file of readdirSync('.github/workflows')) {
    assert.doesNotMatch(readFileSync(`.github/workflows/${file}`, 'utf8'), /node-version:/, file)
  }
})

test('the ruleset waits for the job that needs all the others', () => {
  const rules = JSON.parse(readFileSync('.github/rulesets/master.json', 'utf8')) as {
    rules: { type: string; parameters?: { required_status_checks?: { context: string }[] } }[]
  }
  const required = rules.rules.find((r) => r.type === 'required_status_checks')?.parameters?.required_status_checks
  assert.deepEqual(required?.map((c) => c.context), ['build'])
  const jobs = [...ci.slice(ci.indexOf('\njobs:')).matchAll(/^ {2}(\w+):\s*$/gm)].map((m) => m[1]!)
  const needs = /\n {2}build:[\s\S]*?needs: \[(.*?)\]/.exec(ci)![1]!.split(', ')
  assert.deepEqual([...needs].sort(), jobs.filter((job) => job !== 'build' && job !== 'flaky').sort())
})

test('every path in CODEOWNERS exists', () => {
  for (const line of readFileSync('.github/CODEOWNERS', 'utf8').split(/\r?\n/)) {
    const path = line.split(/\s/)[0]
    if (!path || path.startsWith('#') || path.includes('*')) continue
    assert.ok(existsSync(`.${path}`), path)
  }
})

test('a description needs a summary and a way to test it', () => {
  const template = readFileSync('.github/pull_request_template.md', 'utf8')
  assert.deepEqual(missingFrom(template), ['Summary', 'How to test'])
  assert.deepEqual(missingFrom(''), ['Summary', 'How to test'])
  assert.deepEqual(missingFrom('## Summary\r\n\r\nFaster.\r\n\r\n## How to test\r\n\r\n## Checklist\r\n- [x] a'), ['How to test'])
  assert.deepEqual(missingFrom('## Summary\nFaster.\n## How to test\nRun it.'), [])
  assert.deepEqual(missingFrom(template, ['e2e/looks.spec.ts-snapshots/vote-tv-dark-linux.png', 'public/og.png']), ['Summary', 'How to test', 'Looks', 'Humza said yes'])
  const full = '## Summary\nA.\n## How to test\nB.\n## Looks\nBigger cards.\n'
  assert.deepEqual(missingFrom(full, ['e2e/looks.spec.ts-snapshots/a.png', 'src/index.css']), [])
  assert.deepEqual(missingFrom(full, ['src/index.css (fonts or main colours)']), ['Humza said yes'])
  assert.deepEqual(missingFrom(`${full}\nHumza said yes: in chat, 3 March`, ['brand/lettering.json']), [])
})
