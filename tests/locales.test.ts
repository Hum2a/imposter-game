import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

import { asLanguage, LANGUAGES, pickLanguage } from '../src/i18n/languages.ts'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree, path = ''): [string, string][] =>
  Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[path + k, v]] : flat(v, `${path}${k}.`)))
const read = (language: string) =>
  new Map(flat(JSON.parse(readFileSync(`src/i18n/locales/${language}.json`, 'utf8'))))
const en = read('en')

/** Everything a translation must carry over: {{values}} and <tags>. */
const parts = (text: string) => [...new Set(text.match(/\{\{\w+\}\}|<\/?\w+>/g))].sort().join(' ')

test('every language says everything English does', () => {
  assert.deepEqual(readdirSync('src/i18n/locales').sort(), LANGUAGES.map((l) => `${l}.json`).sort())
  const report: string[] = []
  for (const language of LANGUAGES) {
    const words = read(language)
    for (const [key, text] of en) {
      const mine = words.get(key)
      if (!mine?.trim()) report.push(`${language}: ${key} is missing ("${text}")`)
      else if (parts(mine) !== parts(text)) report.push(`${language}: ${key} needs ${parts(text)}`)
    }
    for (const key of words.keys()) if (!en.has(key)) report.push(`${language}: ${key} is not in English`)
  }
  assert.equal(report.join('\n'), '')
})

test('the game asks for no line that does not exist, and keeps none it never asks for', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
  const code = files.map((f) => readFileSync(join('src', f), 'utf8')).join('\n')
  const exists = (key: string) => en.has(key) || en.has(`${key}_other`)
  const asked = [...code.matchAll(/\bt\(\s*'([\w.]+)'/g), ...code.matchAll(/i18nKey="([\w.]+)"/g)].map((m) => m[1]!)
  assert.ok(asked.length > 500)
  assert.deepEqual([...new Set(asked)].filter((key) => !exists(key)), [])

  const starts = [...code.matchAll(/`([\w.]+(?:[._]|\.[qa]))\$\{/g)].map((m) => m[1]!)
  const used = (key: string) => {
    const base = key.replace(/_(one|other)$/, '')
    return code.includes(`'${base}'`) || code.includes(`"${base}"`) || code.includes(`'${key}'`) || starts.some((s) => key.startsWith(s))
  }
  assert.deepEqual([...en.keys()].filter((key) => !used(key)), [])
})

test('the player’s own language is picked, whatever its accent', () => {
  assert.equal(asLanguage('pt-BR'), 'pt')
  assert.equal(asLanguage('es_MX'), 'es')
  assert.equal(asLanguage('fr'), null)
  assert.equal(pickLanguage('es', ['pt-BR']), 'es')
  assert.equal(pickLanguage('klingon', ['fr-FR', 'pt-PT', 'en']), 'pt')
  assert.equal(pickLanguage(null, []), 'en')
})
