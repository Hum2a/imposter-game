import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Plugin } from 'vite'

export const SITE = 'https://imposter-game.site'

type Page = { title: string; text: string; hidden?: boolean; data?: object }

const lines = JSON.parse(readFileSync(new URL('./src/i18n/locales/en.json', import.meta.url), 'utf8')) as { faq: Record<string, string> }
const FAQ = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: Object.keys(lines.faq)
    .filter((key) => /^q\d$/.test(key))
    .map((key) => ({ '@type': 'Question', name: lines.faq[key], acceptedAnswer: { '@type': 'Answer', text: lines.faq[key.replace('q', 'a')] } })),
}
const GAME = {
  '@context': 'https://schema.org',
  '@type': ['VideoGame', 'WebApplication'],
  name: 'Imposter',
  url: `${SITE}/`,
  image: `${SITE}/og.png`,
  description: 'A word game for three or more friends. Everybody shares a secret word, except one.',
  genre: ['Party game', 'Word game', 'Social deduction'],
  playMode: 'https://schema.org/MultiPlayer',
  numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 3, maxValue: 20 },
  gamePlatform: ['Web browser', 'Discord'],
  applicationCategory: 'GameApplication',
  operatingSystem: 'Any',
  inLanguage: ['en', 'es', 'pt-BR'],
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'GBP' },
}

/** What a search engine or a chat shows for each address, without running the game. `hidden` stays out of search. */
export const PAGES: Record<string, Page> = {
  '/': { title: 'Imposter: a word game where one of you is lying', text: 'Everybody shares a secret word, except one. Give clues, spot the imposter and vote. Free with friends in your browser or on Discord, no account needed.', data: [GAME, FAQ] },
  '/play': { title: 'You’re invited to a table of Imposter', text: 'Pull up a chair. One of us has the wrong word, and we have to find out who.', hidden: true },
  '/tables': { title: 'Find a table · Imposter', text: 'Open tables looking for players. Sit down and start guessing who is lying.' },
  '/daily': { title: 'Daily Imposter: three tables, one liar at each', text: 'A new puzzle every day. Read four clues, spot the one that does not fit, and keep your streak going.' },
  '/how-to-play': { title: 'How to play Imposter', text: 'The rules in a minute: one secret word, one clue each, one imposter, one vote.' },
  '/tutorial': { title: 'Practice round · Imposter', text: 'Try a round of Imposter on your own. It takes about a minute.' },
  '/about': { title: 'About Imposter', text: 'A word game for a table of friends, on the web and in Discord.' },
  '/terms': { title: 'Terms · Imposter', text: 'The terms for playing Imposter.' },
  '/privacy': { title: 'Privacy · Imposter', text: 'What Imposter keeps about you, why, and how to delete it.' },
  '/replay': { title: 'Watch this round of Imposter back', text: 'Work out who is lying before the last moment gives it away.', hidden: true },
  '/player': { title: 'A player’s record · Imposter', text: 'Rounds, wins and badges from the Imposter table.', hidden: true },
  '/status': { title: 'Is it working? · Imposter', text: 'Whether the Imposter tables are open right now.', hidden: true },
}

const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export function withHead(html: string, at: string, page: Page): string {
  const swap = (from: RegExp, to: string) => {
    if (!from.test(html)) throw new Error(`index.html has no ${from}`)
    html = html.replace(from, () => to)
  }
  const [title, text, url] = [safe(page.title), safe(page.text), `${SITE}${at}`]
  swap(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
  swap(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/, `<meta name="description" content="${text}" />`)
  swap(/<link rel="canonical"[^>]*>/, page.hidden ? '<meta name="robots" content="noindex" />' : `<link rel="canonical" href="${url}" />`)
  for (const kind of ['property="og', 'name="twitter']) {
    swap(new RegExp(`<meta ${kind}:title"[^>]*>`), `<meta ${kind}:title" content="${title}" />`)
    swap(new RegExp(`<meta ${kind}:description"[^>]*>`), `<meta ${kind}:description" content="${text}" />`)
  }
  swap(/<meta property="og:url"[^>]*>/, page.hidden ? '' : `<meta property="og:url" content="${url}" />`)
  // Not a script the browser runs, so the security policy has no say in it.
  for (const data of [page.data ?? []].flat()) swap(/<\/head>/, `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>\n</head>`)
  return html
}

/** Invite, replay and record links end in a code. They all get the page of their kind. */
export const REDIRECTS = Object.entries({ '/play/*': '/play', '/replay/*': '/replay', '/player/*': '/player' })

/** One file per address, plus the list for search engines. Cloudflare Pages serves about.html at /about. */
/** The file each of these pages needs next. Named in the HTML, so it does not wait for the first script to ask for it. */
const NEEDS: Record<string, string> = { '/': '/screens/site/LandingPage.tsx', '/play': '/src/App.tsx' }

type Chunk = { type: string; fileName: string; isEntry?: boolean; facadeModuleId?: string | null; imports?: string[] }

/** That file and everything it imports, without what the first script brings anyway. */
export function filesFor(at: string, bundle: Record<string, Chunk>): string[] {
  const need = NEEDS[at]
  if (!need) return []
  const chunks = Object.values(bundle)
  const start = chunks.find((c) => c.facadeModuleId?.replace(/\\/g, '/').endsWith(need))
  if (!start) throw new Error(`No file for ${need}`)
  const all = (from: Chunk | undefined, seen = new Set<string>()) => {
    if (!from || seen.has(from.fileName)) return seen
    seen.add(from.fileName)
    for (const next of from.imports ?? []) all(bundle[next], seen)
    return seen
  }
  const already = all(chunks.find((c) => c.isEntry))
  return [...all(start)].filter((file) => !already.has(file))
}

export function pagesPlugin(): Plugin {
  return {
    name: 'pages',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const file = (name: string) => path.join(dir!, name)
      const html = readFileSync(file('index.html'), 'utf8')
      for (const [at, page] of Object.entries(PAGES)) {
        const early = filesFor(at, bundle as Record<string, Chunk>).map((f) => `<link rel="modulepreload" crossorigin href="/${f}">\n`)
        writeFileSync(file(at === '/' ? 'index.html' : `${at.slice(1)}.html`), withHead(html, at, page).replace('</head>', () => `${early.join('')}</head>`))
      }
      writeFileSync(file('_redirects'), REDIRECTS.map(([from, to]) => `${from} ${to} 200\n`).join(''))
      const urls = Object.entries(PAGES).filter(([, page]) => !page.hidden).map(([at]) => `  <url><loc>${SITE}${at}</loc></url>\n`)
      writeFileSync(file('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('')}</urlset>\n`)
    },
  }
}
