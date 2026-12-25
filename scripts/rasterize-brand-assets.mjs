/**
 * Draws every logo and icon from one mascot, so they cannot drift apart.
 * Run: npm run assets:brand
 * `npm run assets:check` draws them again and compares, without saving. CI runs it.
 *
 * The words are outlines of Alfa Slab One (SIL Open Font License), in brand/lettering.json,
 * because an SVG shown in an <img> cannot load the page's fonts.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const root = join(import.meta.dirname, '..')
const at = (...path) => join(root, ...path)
const letters = JSON.parse(readFileSync(at('brand', 'lettering.json'), 'utf8'))

const C = { felt: '#005e38', feltDark: '#00452a', rail: '#5b3420', card: '#fbf3df', ink: '#1c1410', red: '#c8202f', gold: '#f2c230' }

/** Shifty: a playing card in a hat, watching somebody. Drawn in a 200 by 240 box. `small` drops what blurs at 32px. */
const shifty = (small = false) => `
  <g stroke="${C.ink}" stroke-width="${small ? 11 : 7}" stroke-linejoin="round" stroke-linecap="round">
    <rect x="32" y="52" width="136" height="180" rx="20" fill="${C.card}"/>
    ${small ? '' : `<path d="M144 194c-5-8-17-3-14 7 2 7 9 11 14 17 5-6 12-10 14-17 3-10-9-15-14-7z" fill="${C.red}" stroke="none"/>`}
    <ellipse cx="73" cy="126" rx="${small ? 25 : 22}" ry="${small ? 26 : 23}" fill="#fff"/>
    <ellipse cx="127" cy="126" rx="${small ? 25 : 22}" ry="${small ? 26 : 23}" fill="#fff"/>
    <g fill="${C.ink}" stroke="none"><circle cx="${small ? 84 : 83}" cy="130" r="${small ? 13 : 11}"/><circle cx="${small ? 138 : 137}" cy="130" r="${small ? 13 : 11}"/></g>
    <path d="M78 ${small ? 184 : 180}q24 ${small ? 14 : 12} 46-8" fill="none"/>
    <path d="M52 78C54 34 66 12 84 14c8 1 12 7 18 7s11-6 19-6c17 0 25 22 27 63z" fill="${C.ink}"/>
    <path d="M51 80l2-20c30 9 64 9 94 0l2 20z" fill="${C.red}" stroke="none"/>
    <path d="M10 88c10-16 34-15 90-15s80-1 90 15c-22 16-158 16-180 0z" fill="${C.ink}"/>
  </g>`

const place = (body, x, y, scale, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${body}</g>`

/** The word, `width` wide, its top left corner at x, y. */
const word = (name, x, y, width, fill, extra = '') => {
  const w = letters[name]
  const s = width / w.w
  return `<path transform="translate(${x - w.x * s} ${y - w.y * s}) scale(${s})" d="${w.d}" fill="${fill}" ${extra}/>`
}
const wordHeight = (name, width) => (letters[name].h * width) / letters[name].w

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}\n</svg>\n`

/** The dark edge keeps the letters clear of a cream card behind them. */
const EDGE = 11
const raised = (name, x, y, width, depth) =>
  [depth, 0].map((d) => word(name, x, y + d, width, C.ink, `stroke="${C.ink}" stroke-width="${EDGE}" stroke-linejoin="round"`)).join('') +
  word(name, x, y, width, C.card)

/** A sign with its own felt, so it reads on every theme. */
const logo = svg(600, 300, `
  <defs><clipPath id="felt"><rect x="14" y="14" width="572" height="272" rx="34"/></clipPath></defs>
  <rect x="4" y="4" width="592" height="292" rx="44" fill="${C.rail}"/>
  <rect x="14" y="14" width="572" height="272" rx="34" fill="${C.felt}"/>
  <g clip-path="url(#felt)">
    ${place(shifty(true), 205, 22, 0.95)}
    <rect x="14" y="206" width="572" height="84" fill="${C.felt}"/>
  </g>
  ${raised('IMPOSTER', 44, 180, 512, 6)}`)

/** `pad` keeps the mascot inside the circle a phone may cut the icon to. `round` is for browser tabs. */
const icon = ({ small = false, scale, round = false }) => {
  const s = scale
  return svg(256, 256, `
  <rect width="256" height="256" ${round ? 'rx="56"' : ''} fill="${C.felt}"/>
  ${place(shifty(small), 128 - 100 * s, 128 - 122 * s, s)}`)
}

const fan = (x, y, s) =>
  [-24, -8, 8, 24].map((a, i) => place(`<rect x="-55" y="-300" width="110" height="156" rx="12" fill="${i % 2 ? C.red : C.card}" stroke="${C.ink}" stroke-width="5"/><rect x="-42" y="-287" width="84" height="130" rx="6" fill="none" stroke="${i % 2 ? C.card : C.red}" stroke-width="4"/>`, x, y, s, a)).join('')

/** The wide picture for links and for Discord's activity shelf. */
const poster = (w, h) => {
  const big = w * 0.56
  const left = w * 0.055
  const top = h * 0.3
  const tag = top + wordHeight('IMPOSTER', big) + h * 0.09
  return svg(w, h, `
  <rect width="${w}" height="${h}" fill="${C.rail}"/>
  <rect x="${w * 0.018}" y="${w * 0.018}" width="${w * 0.964}" height="${h - w * 0.036}" rx="${w * 0.03}" fill="${C.felt}"/>
  <ellipse cx="${w * 0.79}" cy="${h * 0.86}" rx="${w * 0.17}" ry="${h * 0.05}" fill="${C.feltDark}"/>
  ${fan(w * 0.79, h * 1.02, w / 900)}
  ${place(shifty(), w * 0.79 - 100 * (h / 330), h * 0.13, h / 330, 0)}
  ${raised('IMPOSTER', left, top, big, w * 0.009)}
  ${word('TAGLINE', left + 4, tag, big * 0.86, C.gold)}`)
}

const tab = icon({ small: true, scale: 1.1, round: true })
const app = icon({ scale: 0.98 })
const maskable = icon({ scale: 0.8 })

const checking = process.argv.includes('--check')
const stale = []

const text = (source, ...path) => {
  if (!checking) return writeFileSync(at(...path), source)
  if (readFileSync(at(...path), 'utf8').replace(/\r\n/g, '\n') !== source.replace(/\r\n/g, '\n')) stale.push(path.join('/'))
}

/** Edges come out a touch different on another computer, so a few pixels may be off. A changed drawing moves far more. */
const ALLOWED = 0.004
const png = async (source, w, h, ...path) => {
  const picture = sharp(Buffer.from(source), { density: 300 }).resize(w, h).png({ compressionLevel: 9, palette: true })
  if (!checking) return picture.toFile(at(...path))
  const pixels = (from) => sharp(from).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const [now, saved] = await Promise.all([pixels(await picture.toBuffer()), pixels(at(...path))])
  let off = saved.info.width === w && saved.info.height === h ? 0 : Infinity
  for (let i = 0; off < Infinity && i < now.data.length; i += 4) {
    if ([0, 1, 2, 3].some((c) => Math.abs(now.data[i + c] - saved.data[i + c]) > 48)) off++
  }
  if (off > w * h * ALLOWED) stale.push(path.join('/'))
}

text(logo, 'public', 'logo.svg')
text(tab, 'public', 'favicon.svg')

await Promise.all([
  png(logo, 1200, 600, 'public', 'logo.png'),
  png(tab, 32, 32, 'public', 'favicon-32x32.png'),
  png(tab, 16, 16, 'public', 'favicon-16x16.png'),
  png(app, 180, 180, 'public', 'apple-touch-icon.png'),
  png(app, 192, 192, 'public', 'icon-192.png'),
  png(app, 512, 512, 'public', 'logo-square-512.png'),
  png(maskable, 512, 512, 'public', 'icon-maskable-512.png'),
  png(poster(1200, 630), 1200, 630, 'public', 'og.png'),
  // Uploaded by hand in Discord's developer portal.
  png(maskable, 1024, 1024, 'brand', 'discord-icon-1024.png'),
  png(poster(1024, 576), 1024, 576, 'brand', 'discord-cover-1024x576.png'),
])
for (const file of stale) console.log(`${process.env.CI ? '::error::' : ''}${file} is not what the script draws. Run npm run assets:brand and commit it.`)
if (!checking) console.log('Drew the logo, tab, app, link and Discord pictures.')
else if (stale.length === 0) console.log('Every picture matches the drawing.')
process.exitCode = stale.length ? 1 : 0
