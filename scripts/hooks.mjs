/** Runs after `npm install`: git uses the checks in .githooks before each commit. */
import { execFileSync } from 'node:child_process'

try {
  if (!process.env.CI && !process.env.CF_PAGES) execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' })
} catch {
  // Not a git copy. Fine.
}
