import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addSection, next, notes, setVersion } from '../scripts/release.mjs'

test('the next version', () => {
  assert.equal(next('0.1.9', 'patch'), '0.1.10')
  assert.equal(next('0.1.9', 'minor'), '0.2.0')
  assert.equal(next('0.1.9', 'major'), '1.0.0')
  assert.throws(() => next('0.1.9', 'big'))
})

test('notes come from what players would notice', () => {
  const section = notes('0.2.0', '2026-12-25', [
    '[CF-Pages-Skip] feat: bots to fill small tables (#74)',
    'fix(lobby): the host keeps the crown',
    'refactor: one timer',
    '[CF-Pages-Skip] docs: a README',
    'ci: faster',
    'Bump vite from 8.0.8 to 8.4.2 (#49)',
  ])
  assert.equal(
    section,
    '## [0.2.0] - 2026-12-25\n\n### Added\n\n- Bots to fill small tables (#74)\n\n### Changed\n\n- One timer\n\n### Fixed\n\n- The host keeps the crown\n'
  )
})

test('a new section goes above the last one, or at the end of an empty changelog', () => {
  assert.equal(addSection('# Changelog\n\nHi.\n', '## [1]\n'), '# Changelog\n\nHi.\n\n## [1]\n')
  assert.equal(addSection('# Changelog\n\n## [1]\nold\n', '## [2]\nnew\n'), '# Changelog\n\n## [2]\nnew\n\n## [1]\nold\n')
})

test("only the project's own version changes in a lock file", () => {
  const lock = '{"version": "0.1.0", "packages": {"": {"version": "0.1.0"}, "node_modules/x": {"version": "0.1.0"}}}'
  assert.equal(setVersion(lock, '0.1.0', '0.2.0'), '{"version": "0.2.0", "packages": {"": {"version": "0.2.0"}, "node_modules/x": {"version": "0.1.0"}}}')
})
