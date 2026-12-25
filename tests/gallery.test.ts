import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const pieces = readFileSync(new URL('../gallery/pieces.tsx', import.meta.url), 'utf8')

test('the gallery shows every component, or says where else to see it', () => {
  const files = readdirSync(new URL('../src/components/', import.meta.url), { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.tsx'))
  assert.ok(files.length > 60)
  const shown = [...pieces.matchAll(/file: '([^']+)'/g)].flatMap((m) => m[1]!.split(', '))
  const elsewhere = [...pieces.slice(pieces.indexOf('ELSEWHERE')).matchAll(/^ {2}'([^']+\.tsx)':/gm)].map((m) => m[1]!)
  const listed = [...shown, ...elsewhere].filter((f) => f !== 'src/index.css')
  assert.deepEqual(files.filter((f) => !listed.includes(f)), [], 'add these to gallery/pieces.tsx')
  assert.deepEqual(listed.filter((f) => !files.includes(f)), [], 'these are gone')
})

test('nothing in the game reaches into the gallery', () => {
  const files = readdirSync(new URL('../src/', import.meta.url), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  for (const f of files) assert.doesNotMatch(readFileSync(new URL(`../src/${f.replaceAll('\\', '/')}`, import.meta.url), 'utf8'), /from '[^']*gallery\//, f)
})
