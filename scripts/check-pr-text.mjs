/** Reads a pull request description from stdin and says what is missing. Used by CI, which also gives it a list of the changed files. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** What people know the game by. Only Humza decides on these (docs/DESIGN_QA.md). */
export const IDENTITY = ['brand/', 'public/logo', 'public/favicon', 'public/icon-', 'public/apple-touch-icon', 'public/og.png', 'scripts/rasterize-brand-assets.mjs', 'src/index.css (fonts or main colours)']
const PICTURES = 'e2e/looks.spec.ts-snapshots/'

/** @param {string} body @param {string[]} [files] @returns {string[]} */
export function missingFrom(body, files = []) {
  const text = body.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '')
  const needed = ['Summary', 'How to test', ...(files.some((f) => f.startsWith(PICTURES)) ? ['Looks'] : [])]
  const missing = needed.filter((heading) => {
    const part = text.split(/^## /m).find((p) => p.split('\n')[0]?.trim().toLowerCase() === heading.toLowerCase())
    return !part || !part.split('\n').slice(1).join('').trim()
  })
  const identity = files.some((f) => IDENTITY.some((start) => f.startsWith(start)))
  return identity && !/^Humza said yes: *\S/m.test(text) ? [...missing, 'Humza said yes'] : missing
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let body = ''
  for await (const chunk of process.stdin) body += chunk
  const files = process.argv[2] ? readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter(Boolean) : []
  const missing = missingFrom(body, files)
  for (const heading of missing) {
    console.log(
      heading === 'Humza said yes'
        ? '::error::This changes the logo, fonts or main colours. Ask Humza first, then add a line "Humza said yes: <where or when>" (docs/DESIGN_QA.md).'
        : `::error::The description needs something under "## ${heading}". Edit it, then re-run this job.`
    )
  }
  process.exitCode = missing.length ? 1 : 0
}
