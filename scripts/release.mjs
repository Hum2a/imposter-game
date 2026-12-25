/**
 * Makes a release (docs/RELEASES.md).
 *   npm run release -- patch|minor|major   writes the new version and its changelog section, for a pull request
 *   npm run release -- tag                 after that is merged: tags it on master
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const FILES = ['package.json', 'package-lock.json', 'server/package.json', 'server/package-lock.json']
const SECTIONS = { feat: 'Added', fix: 'Fixed', security: 'Security', perf: 'Changed', refactor: 'Changed', change: 'Changed' }
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

/** @param {string} version @param {string} size */
export function next(version, size) {
  const [major, minor, patch] = version.split('.').map(Number)
  if (size === 'major') return `${major + 1}.0.0`
  if (size === 'minor') return `${major}.${minor + 1}.0`
  if (size === 'patch') return `${major}.${minor}.${patch + 1}`
  throw new Error('Say patch, minor or major.')
}

/** Commit subjects to a changelog section. Tests, docs, CI and package updates are left out. @param {string[]} subjects */
export function notes(version, date, subjects) {
  /** @type {Record<string, string[]>} */
  const found = {}
  for (const subject of subjects) {
    const m = /^(?:\[CF-Pages-Skip\] )?(\w+)(?:\([^)]*\))?!?: (.+)$/.exec(subject)
    const section = m && SECTIONS[m[1]]
    if (section) (found[section] ??= []).push(`- ${m[2][0].toUpperCase()}${m[2].slice(1)}`)
  }
  const parts = ['Added', 'Changed', 'Fixed', 'Security'].filter((s) => found[s]).map((s) => `### ${s}\n\n${found[s].join('\n')}\n`)
  return `## [${version}] - ${date}\n\n${parts.join('\n') || 'Small updates.\n'}`
}

/** Puts a section above the newest one. @param {string} changelog @param {string} section */
export function addSection(changelog, section) {
  const at = changelog.search(/^## \[/m)
  return at === -1 ? `${changelog.trimEnd()}\n\n${section}` : `${changelog.slice(0, at)}${section}\n${changelog.slice(at)}`
}

/** Only the package's own version, never a dependency's. @param {string} json @param {string} from @param {string} to */
export function setVersion(json, from, to) {
  const own = json.indexOf('"node_modules/')
  const head = own === -1 ? json : json.slice(0, own)
  return head.replaceAll(`"version": "${from}"`, `"version": "${to}"`) + json.slice(head.length)
}

function main() {
  const [size] = process.argv.slice(2)
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  if (size === 'tag') {
    git('fetch', 'origin', 'master', '--tags')
    if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/master')) throw new Error('Check out the newest master first.')
    if (git('tag', '-l', `v${version}`)) throw new Error(`v${version} is already tagged.`)
    git('tag', `v${version}`)
    git('push', 'origin', `v${version}`)
    console.log(`Tagged v${version}. The Release verify workflow tests it now.`)
    return
  }
  const to = next(version, size)
  const since = git('tag', '-l', `v${version}`) ? `v${version}..HEAD` : 'HEAD'
  const section = notes(to, new Date().toISOString().slice(0, 10), git('log', since, '--no-merges', '--format=%s').split('\n'))
  for (const file of FILES.filter((f) => existsSync(f))) writeFileSync(file, setVersion(readFileSync(file, 'utf8'), version, to))
  writeFileSync('CHANGELOG.md', addSection(readFileSync('CHANGELOG.md', 'utf8').replace(/\r\n/g, '\n'), section))
  console.log(`${version} → ${to}. Read CHANGELOG.md, open a pull request, and after merging run: npm run release -- tag`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main()
