import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
const size = (file: string) => {
  const png = readFileSync(file)
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
}

test('every icon the manifest names exists at the size it claims', () => {
  const { icons, screenshots } = JSON.parse(readFileSync(join(root, 'public/manifest.webmanifest'), 'utf8'))
  assert.ok(icons.some((i: { purpose?: string }) => i.purpose === 'maskable'))
  assert.deepEqual(new Set(screenshots.map((s: { form_factor: string }) => s.form_factor)), new Set(['narrow', 'wide']))
  for (const icon of [...icons, ...screenshots]) assert.equal(size(join(root, 'public', icon.src)), icon.sizes, icon.src)
})

test('every picture the page head names exists at the size it claims', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  for (const [, href, rest] of html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"([^>]*)>/g)) {
    const file = join(root, 'public', href!)
    assert.ok(existsSync(file), href)
    const claimed = /sizes="(\d+x\d+)"/.exec(rest!)?.[1]
    if (claimed) assert.equal(size(file), claimed, href)
  }
  assert.equal(size(join(root, 'public/og.png')), '1200x630')
})
