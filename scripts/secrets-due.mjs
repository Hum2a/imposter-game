/** Fails when a secret in docs/SECRETS.md is past its "Change by" date. Runs every Monday (.github/workflows/domain.yml). */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** @param {string} guide @param {string} today @returns {string[]} */
export function due(guide, today) {
  return guide.split('\n').flatMap((line) => {
    const cells = line.split('|').map((c) => c.trim())
    return /^\d{4}-\d\d-\d\d$/.test(cells[5] ?? '') && cells[5] < today ? [`${cells[1].replaceAll('`', '')}: change it, it was due ${cells[5]}`] : []
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const late = due(readFileSync('docs/SECRETS.md', 'utf8'), new Date().toISOString().slice(0, 10))
  for (const line of late) console.error(line)
  if (late.length) process.exit(1)
  console.log('No secret is due for a change.')
}
