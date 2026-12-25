import { defineConfig, devices } from '@playwright/test'

/** Non-empty or default — `??` misses `""`, which would bake an empty PartyKit host and trap e2e on “game server not configured”. */
function e2eEnv(name: string, fallback: string): string {
  const v = process.env[name]
  if (v == null) return fallback
  const t = v.trim()
  return t === '' ? fallback : t
}

/** Set to try a site that is already up: PREVIEW_URL=https://… npx playwright test preview.spec */
const preview = process.env.PREVIEW_URL?.trim()

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  // A test that only passed the second time gets a warning on the pull request.
  reporter: process.env.CI ? [['list'], ['./e2e/flaky-reporter.ts']] : 'list',
  /** Default 30s is shorter than several expects (120s); slow cold builds + PartyKit need headroom. */
  timeout: 120_000,
  use: {
    baseURL: preview || 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    // Files answered by the offline copy are invisible to `page.route`. offline.spec.ts turns it on.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: preview ? undefined : [...(process.env.LOOKS ? [{
    command: 'npm run gallery -- --host 127.0.0.1',
    url: 'http://127.0.0.1:4174/gallery/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { LOOKS: '1', VITE_DISCORD_CLIENT_ID: '0' },
  }] : []), {
    // Always build here so the env below (VITE_DISCORD_MOCK=1) is baked
    // into the bundle. CI's earlier build step has no mock flag, and
    // previewing that bundle puts the host in a random web-guest room
    // instead of the mock room the axe guest socket joins — the guest
    // then never leaves 'lobby' (CI runs 49398091459, 49399915548).
    command:
      'npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      VITE_DISCORD_CLIENT_ID: e2eEnv('VITE_DISCORD_CLIENT_ID', '0'),
      VITE_DISCORD_MOCK: '1',
      VITE_PARTYKIT_HOST: e2eEnv('VITE_PARTYKIT_HOST', '127.0.0.1:1999'),
      VITE_DISCORD_TOKEN_URL: e2eEnv(
        'VITE_DISCORD_TOKEN_URL',
        'https://example.com/api/token'
      ),
    },
  }],
})
