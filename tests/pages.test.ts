import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { PAGES, REDIRECTS, SITE, withHead } from '../vite-plugin-pages.ts'

const html = readFileSync('index.html', 'utf8')

test('every page of the site has its own title and words for search and chat', () => {
  const root = readFileSync('src/lib/site-routes.ts', 'utf8')
  const paths = [...root.matchAll(/'(\/[a-z-]+)\/?'/g)].map((m) => m[1]!)
  assert.ok(paths.length > 8)
  assert.deepEqual([...new Set(paths)].filter((path) => !PAGES[path]), [], 'add these to vite-plugin-pages.ts')
  const all = Object.values(PAGES)
  assert.equal(new Set(all.map((p) => p.title)).size, all.length)
  for (const [at, page] of Object.entries(PAGES)) {
    assert.ok(page.title.length <= 60, `${at}: search engines cut titles after 60 letters`)
    assert.ok(page.text.length <= 160, `${at}: search engines cut descriptions after 160 letters`)
    const out = withHead(html, at, page)
    for (const tag of ['<title>', 'og:title', 'og:description', 'twitter:title', 'twitter:description', 'name="description"']) assert.equal(out.split(tag).length, 2, `${at} ${tag}`)
    assert.doesNotMatch(out, /content=""/, at)
    assert.equal(out.includes(`<link rel="canonical" href="${SITE}${at}" />`), !page.hidden, at)
    assert.equal(out.includes('noindex'), Boolean(page.hidden), at)
  }
})

test('invites never say which table they are for, and only point at pages that exist', () => {
  for (const [, to] of REDIRECTS) assert.ok(PAGES[to]?.hidden)
})

test('the data for search engines is valid, and says what the page says', () => {
  const out = withHead(html, '/', PAGES['/']!)
  const [game, faq] = [...out.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
  assert.equal(game.name, 'Imposter')
  const lines = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8')).faq
  assert.deepEqual(faq.mainEntity.map((q: { name: string }) => q.name), [1, 2, 3, 4, 5, 6].map((n) => lines[`q${n}`]))
  assert.match(readFileSync('src/screens/site/LandingPage.tsx', 'utf8'), /FAQ = \[1, 2, 3, 4, 5, 6\]/)
})
