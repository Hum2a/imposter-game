import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const guides = readdirSync('docs').filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => `docs/${f}`)
const rules = readdirSync('.cursor/rules').map((f) => `.cursor/rules/${f}`)
const decisions = readdirSync('docs/decisions').filter((f) => f !== 'README.md')
const pages = [...rules, ...decisions.map((f) => `docs/decisions/${f}`), 'docs/decisions/README.md', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'AGENTS.md', 'docs/README.md', 'docs/archive/README.md', ...guides]

test('every link between the guides leads somewhere', () => {
  const broken = pages.flatMap((page) =>
    [...readFileSync(page, 'utf8').matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)]
      .map((m) => m[1]!)
      .filter((link) => !existsSync(path.join(path.dirname(page), link)))
      .map((link) => `${page} → ${link}`)
  )
  assert.deepEqual(broken, [])
})

test('every guide is in the index', () => {
  const index = readFileSync('docs/README.md', 'utf8')
  assert.deepEqual(guides.filter((page) => !index.includes(`(./${path.basename(page)})`)), [])
})

test('the README names only commands that exist', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }
  const named = pages.flatMap((page) => [...readFileSync(page, 'utf8').matchAll(/npm run ([a-z0-9:]+)/g)].map((m) => m[1]!))
  assert.deepEqual([...new Set(named)].filter((name) => !(name in scripts)), [])
})

test('the rules for agents stay short, and AGENTS.md leads to each', () => {
  const lines = (file: string) => readFileSync(file, 'utf8').split('\n').length
  assert.ok(lines('AGENTS.md') <= 120, 'AGENTS.md is over 120 lines: move something to an area')
  assert.deepEqual(rules.filter((file) => lines(file) > 80), [])
  const start = readFileSync('AGENTS.md', 'utf8')
  assert.deepEqual(rules.filter((file) => !start.includes(`(${file})`)), [])
  assert.match(readFileSync('CLAUDE.md', 'utf8'), /^@AGENTS\.md\s*$/)
})

test('every file the rules and guides name still exists', () => {
  // What the README of the archive describes is gone on purpose.
  const named = pages
    .filter((page) => !page.includes('archive'))
    .flatMap((page) =>
      [...readFileSync(page, 'utf8').matchAll(/`((?:src|server|workers|tests|e2e|scripts|gallery|docs|supabase|\.github|\.cursor)\/[\w./-]+)`/g)].map((m) => ({ page, file: m[1]! }))
    )
  assert.ok(named.length > 50)
  assert.deepEqual(named.filter(({ file }) => !existsSync(file)).map(({ page, file }) => `${page} → ${file}`), [])
})

test('every decision is in the list, with a number of its own', () => {
  const index = readFileSync('docs/decisions/README.md', 'utf8')
  assert.deepEqual(decisions.filter((file) => !index.includes(`(./${file})`)), [])
  assert.deepEqual(decisions.map((file) => file.slice(0, 3)), decisions.map((_, i) => String(i + 1).padStart(3, '0')))
})

test('the checks named in the threat model exist', () => {
  const named = [...readFileSync('docs/THREATS.md', 'utf8').matchAll(/`([a-z-]+)\.(test|spec)`/g)]
  assert.ok(named.length > 10)
  const missing = named.filter(([, name, kind]) => !existsSync(kind === 'test' ? `tests/${name}.test.ts` : `e2e/${name}.spec.ts`))
  assert.deepEqual(missing.map(([whole]) => whole), [])
})
