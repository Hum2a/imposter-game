/** Reads a pull request description from stdin and says what is missing. Used by CI. */
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** @param {string} body @returns {string[]} */
export function missingFrom(body) {
  const text = body.replace(/\r\n/g, '\n').replace(/<!--[\s\S]*?-->/g, '')
  return ['Summary', 'How to test'].filter((heading) => {
    const part = text.split(/^## /m).find((p) => p.split('\n')[0]?.trim().toLowerCase() === heading.toLowerCase())
    return !part || !part.split('\n').slice(1).join('').trim()
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let body = ''
  for await (const chunk of process.stdin) body += chunk
  const missing = missingFrom(body)
  for (const heading of missing) console.log(`::error::The description needs something under "## ${heading}". Edit it, then re-run this job.`)
  process.exitCode = missing.length ? 1 : 0
}
