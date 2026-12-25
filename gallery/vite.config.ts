import { execFileSync } from 'node:child_process'
import { defineConfig, mergeConfig, type ConfigEnv, type Plugin } from 'vite'
import game from '../vite.config.ts'

/** The same fixed tables as the picture tests, made by the real game server code. */
const tables: Plugin = {
  name: 'gallery-tables',
  resolveId: (id) => (id === 'virtual:tables' ? '\0tables' : undefined),
  load(id) {
    if (id !== '\0tables') return
    const json = execFileSync(process.execPath, ['--experimental-strip-types', 'e2e/looks-tables.ts', String(Date.parse('2026-01-05T12:00:00Z'))], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return `export default ${json}`
  },
}

/** `npm run gallery`. A site of its own, so nothing here can end up in the game. */
export default defineConfig(async (env: ConfigEnv) =>
  mergeConfig(await (typeof game === 'function' ? game(env) : game), { plugins: [tables], server: { port: 4174, strictPort: true, open: process.env.CI || process.env.LOOKS ? false : '/gallery/' } })
)
