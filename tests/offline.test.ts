import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { isApplePhone } from '../src/lib/install.ts'
import { offlineFiles, type BuiltFile } from '../vite-plugin-offline.ts'

test('the offline copy holds the pages that work alone and what they need, and nothing heavy', () => {
  const chunk = (name: string, imports: string[] = [], isEntry = false): BuiltFile => ({ type: 'chunk', name, fileName: `assets/${name}-x1.js`, imports, isEntry })
  const asset = (fileName: string): BuiltFile => ({ type: 'asset', fileName: `assets/${fileName}` })
  const files = offlineFiles([
    chunk('index', ['assets/react-x1.js'], true),
    chunk('react'),
    chunk('App', ['assets/supabase-client-x1.js', 'assets/react-x1.js']),
    chunk('supabase-client'),
    chunk('TutorialPage'),
    chunk('PrivacyPage'),
    chunk('discord-sdk'),
    chunk('es'),
    asset('index-x1.css'),
    asset('courier-prime-latin-400-normal-x1.woff2'),
    asset('courier-prime-latin-400-normal-x1.woff'),
    asset('courier-prime-latin-ext-400-normal-x1.woff2'),
    asset('opendyslexic-latin-400-normal-x1.woff2'),
  ])
  assert.deepEqual(
    files.filter((f) => f.startsWith('/assets/')).map((f) => f.slice(8)),
    ['App-x1.js', 'TutorialPage-x1.js', 'courier-prime-latin-400-normal-x1.woff2', 'index-x1.css', 'index-x1.js', 'react-x1.js', 'supabase-client-x1.js']
  )
  assert.equal(files[0], '/', 'the page itself')
})

test('the worker leaves the game server and everything that is not a page or file alone', () => {
  const source = readFileSync('src/offline-worker.js', 'utf8')
  assert.match(source, /request\.method !== 'GET' \|\| url\.origin !== location\.origin\) return/)
  assert.equal(source.split("'__VERSION__'").length, 2)
  assert.equal(source.split('__FILES__').length, 2)
})

test('iPhones and iPads are told how to install by hand, and Macs are not', () => {
  assert.equal(isApplePhone('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', 5), true)
  assert.equal(isApplePhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), true)
  assert.equal(isApplePhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0), false)
  assert.equal(isApplePhone('Mozilla/5.0 (Linux; Android 16; Pixel 9)', 5), false)
})
