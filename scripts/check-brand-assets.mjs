/**
 * Draws every logo and icon again in a spare folder and compares them with the saved ones. CI runs it.
 * It has its own file so that a change to the drawing script always means a change to the drawing (docs/DESIGN_QA.md).
 * Run: npm run assets:check
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const root = join(import.meta.dirname, '..')
const cache = join(root, 'node_modules', '.cache')
mkdirSync(cache, { recursive: true })
// Inside node_modules, so the copied script still finds its packages.
const spare = mkdtempSync(join(cache, 'brand-'))

/** Edges come out a touch different on another computer, so a few pixels may be off. A changed drawing moves far more. */
const ALLOWED = 0.004
const pixels = (file) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
const text = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

async function same(drawn, saved) {
  if (drawn.endsWith('.svg')) return text(drawn) === text(saved)
  const [now, then] = await Promise.all([pixels(drawn), pixels(saved)])
  if (now.info.width !== then.info.width || now.info.height !== then.info.height) return false
  let off = 0
  for (let i = 0; i < now.data.length; i += 4) {
    if ([0, 1, 2, 3].some((c) => Math.abs(now.data[i + c] - then.data[i + c]) > 48)) off++
  }
  return off <= now.info.width * now.info.height * ALLOWED
}

try {
  for (const folder of ['scripts', 'brand', 'public']) mkdirSync(join(spare, folder))
  for (const file of ['scripts/rasterize-brand-assets.mjs', 'brand/lettering.json']) cpSync(join(root, file), join(spare, file))
  execFileSync(process.execPath, [join(spare, 'scripts', 'rasterize-brand-assets.mjs')])
  const drawn = ['brand', 'public'].flatMap((folder) => readdirSync(join(spare, folder)).map((name) => `${folder}/${name}`)).filter((file) => !file.endsWith('.json'))
  const stale = []
  for (const file of drawn) if (!(await same(join(spare, file), join(root, file)))) stale.push(file)
  for (const file of stale) console.log(`${process.env.CI ? '::error::' : ''}${file} is not what the script draws. Run npm run assets:brand and commit it.`)
  if (stale.length === 0) console.log(`All ${drawn.length} pictures match the drawing.`)
  process.exitCode = stale.length ? 1 : 0
} finally {
  rmSync(spare, { recursive: true, force: true })
}
