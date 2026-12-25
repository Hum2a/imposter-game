/**
 * Accepts the pictures CI just took as the new right ones: node scripts/save-looks.mjs [branch]
 * Look at them first. CI uploads them when a screen changed (docs/LOOKS.md).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'

const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim()
const branch = process.argv[2] ?? run('git', 'branch', '--show-current')
const id = run('gh', 'run', 'list', '--workflow', 'ci.yml', '--branch', branch, '--limit', '1', '--json', 'databaseId', '--jq', '.[0].databaseId')
if (!id) throw new Error(`no CI run for ${branch}`)

const from = mkdtempSync(path.join(tmpdir(), 'imposter-looks-'))
const to = 'e2e/looks.spec.ts-snapshots'
try {
  run('gh', 'run', 'download', id, '--name', 'looks', '--dir', from)
  mkdirSync(to, { recursive: true })
  const files = readdirSync(from).filter((f) => f.endsWith('-linux.png'))
  // 256 colours is far closer than the comparison minds, and takes a third of the space.
  for (const f of files) writeFileSync(path.join(to, f), await sharp(path.join(from, f)).png({ palette: true, colours: 256, dither: 0, effort: 10 }).toBuffer())
  console.log(`${files.length} pictures saved. Look through them with git diff, then commit.`)
} finally {
  rmSync(from, { recursive: true, force: true })
}
