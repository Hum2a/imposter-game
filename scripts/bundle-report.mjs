/**
 * What is in the scripts we ship, and what grew. CI puts the result on every pull request.
 *   node scripts/bundle-report.mjs save sizes.json        builds and measures this folder
 *   node scripts/bundle-report.mjs show sizes.json [old.json]   prints it, against an older one if given
 * Add --modules to see single files, which is how to find out why something is big.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

/** `index-CiSK4nIJ.js` keeps its name when its contents change. */
export const plainName = (file) => path.basename(file).replace(/-[\w-]{8}(\.\w+)$/, '$1')

/** The package a file comes from, or which part of our own code. */
export function ownerOf(id) {
  const file = id.replace(/\\/g, '/').replace(/^\0/, '').split('?')[0]
  const pkg = /^.*\/node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(file)?.[1]
  if (pkg) return pkg
  return /\/(?:src|server\/src)\/(?:i18n\/locales|data|[^/]+)/.exec(file)?.[0].slice(1) ?? 'other'
}

async function measure() {
  const { build } = await import('vite')
  const outDir = mkdtempSync(path.join(tmpdir(), 'imposter-bundle-'))
  try {
    const result = await build({ logLevel: 'error', build: { outDir, emptyOutDir: true } })
    const files = {}
    for (const chunk of [result].flat().flatMap((r) => r.output)) {
      if (chunk.type !== 'chunk' && !/\.css$/.test(chunk.fileName)) continue
      const modules = Object.entries(chunk.modules ?? {}).map(([id, m]) => [ownerOf(id), path.relative(process.cwd(), id.split('?')[0]).replace(/\\/g, '/'), m.renderedLength])
      const name = plainName(chunk.fileName)
      const kb = gzipSync(chunk.type === 'chunk' ? chunk.code : chunk.source).length
      const at = (files[name] ??= { gzip: 0, start: Boolean(chunk.isEntry), modules: [] })
      at.gzip += kb
      at.modules.push(...modules)
    }
    return files
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}

const kb = (bytes) => (bytes / 1024).toFixed(1)
const change = (now, before) => {
  const d = now - before
  return Math.abs(d) < 52 ? '' : `${d > 0 ? '+' : '−'}${kb(Math.abs(d))}`
}

/** Markdown: the total, then every file that is big or changed. */
export function report(now, before, { modules = false } = {}) {
  const total = (files) => Object.values(files).reduce((n, f) => n + f.gzip, 0)
  const names = [...new Set([...Object.keys(now), ...Object.keys(before ?? {})])]
  const size = (files, name) => files?.[name]?.gzip ?? 0
  const rows = names
    .filter((n) => size(now, n) >= 10 * 1024 || (before && change(size(now, n), size(before, n))))
    .sort((a, b) => size(now, b) - size(now, a))
    .map((n) => `| ${n} | ${now[n] ? kb(now[n].gzip) : 'gone'} | ${before ? change(size(now, n), size(before, n)) || 'same' : ''} |`)
  const lines = ['| File | KB | Change |', '|---|---|---|', ...rows, `| **All ${Object.keys(now).length} files** | ${kb(total(now))} | ${before ? change(total(now), total(before)) || 'same' : ''} |`]
  const inside = Object.entries(now).sort((a, b) => b[1].gzip - a[1].gzip).filter(([, f]) => f.gzip >= 20 * 1024 && f.modules.length > 1)
  for (const [name, file] of inside) {
    const sums = {}
    for (const [owner, module, bytes] of file.modules) sums[modules ? module : owner] = (sums[modules ? module : owner] ?? 0) + bytes
    const top = Object.entries(sums).sort((a, b) => b[1] - a[1]).slice(0, modules ? 40 : 8)
    lines.push('', `<details><summary>Inside ${name}</summary>`, '', '| | KB before zipping |', '|---|---|', ...top.map(([what, bytes]) => `| ${what} | ${kb(bytes)} |`), '', '</details>')
  }
  return lines.join('\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [what, file, old] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
  if (what === 'save' && file) writeFileSync(file, JSON.stringify(await measure()))
  else if (what === 'show' && file) console.log(report(read(file), old ? read(old) : null, { modules: process.argv.includes('--modules') }))
  else throw new Error('Say "save <file>" or "show <file> [older file]".')
}
