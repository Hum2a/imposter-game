import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const guides = readdirSync('docs').filter((f) => f.endsWith('.md') && f !== 'README.md').map((f) => `docs/${f}`)
const pages = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'AGENTS.md', 'docs/README.md', 'docs/archive/README.md', ...guides]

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

test('the checks named in the threat model exist', () => {
  const named = [...readFileSync('docs/THREATS.md', 'utf8').matchAll(/`([a-z-]+)\.(test|spec)`/g)]
  assert.ok(named.length > 10)
  const missing = named.filter(([, name, kind]) => !existsSync(kind === 'test' ? `tests/${name}.test.ts` : `e2e/${name}.spec.ts`))
  assert.deepEqual(missing.map(([whole]) => whole), [])
})
