import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { discordTokenDevPlugin } from './vite-plugin-discord-token.ts'
import { headersPlugin } from './vite-plugin-headers.ts'
import { noticesPlugin } from './vite-plugin-notices.ts'
import { offlinePlugin } from './vite-plugin-offline.ts'
import { pagesPlugin } from './vite-plugin-pages.ts'
import { startPlugin } from './vite-plugin-start.ts'
import { toyPlugin } from './vite-plugin-toy.ts'

/** Trim, strip wrapping quotes, strip scheme/slashes — same intent as `normalizedPartyKitHost()`. */
function normalizePartyKitHostInput(raw: string | undefined): string {
  if (raw == null) return ''
  let t = String(raw).trim()
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'"))
  ) {
    t = t.slice(1, -1).trim()
  }
  return t.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}

/** The commit, so an error can be tied to a release. */
function releaseId(): string {
  const given = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA
  if (given) return given.slice(0, 7)
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'unknown'
  }
}

/**
 * Single source of truth for what gets baked as `import.meta.env.VITE_PARTYKIT_HOST`.
 * Explicit `define` avoids cases where Rolldown/Vite env injection misses `process.env` on CI (e.g. some Pages builds).
 */
function coalescePartyKitHostForEmbed(fileEnv: Record<string, string>): string {
  const candidates = [
    process.env.VITE_PARTYKIT_HOST,
    process.env.VITE_PARTY_KIT_HOST,
    fileEnv.VITE_PARTYKIT_HOST,
    fileEnv.VITE_PARTY_KIT_HOST,
  ]
  for (const c of candidates) {
    const v = normalizePartyKitHostInput(c)
    if (v !== '') return v
  }
  return ''
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const embeddedPartyKitHost = coalescePartyKitHostForEmbed(env)

  if (mode === 'production') {
    console.log(
      `[imposter-build] VITE_PARTYKIT_HOST → client bundle: ${embeddedPartyKitHost ? `yes (${embeddedPartyKitHost.length} chars)` : 'MISSING'}`
    )
  }

  if (mode === 'production' && process.env.CF_PAGES === '1') {
    const branch = process.env.CF_PAGES_BRANCH ?? '(unknown branch)'
    if (!embeddedPartyKitHost) {
      console.error(
        '\n[vite] Cloudflare Pages build: VITE_PARTYKIT_HOST is missing or empty after coalesce.\n' +
          `  Branch: ${branch}\n` +
          '  If the build log shows `Build environment variables: (none found)` from wrangler.toml, dashboard Variables\n' +
          '  usually do NOT reach `npm run build`. Add `[vars]` in **wrangler.toml** (see file comments) or run\n' +
          '  `npx wrangler pages download config` to sync. Replace YOUR_* placeholders with your real public values.\n' +
          '  Otherwise: Dashboard → Workers & Pages → Settings → Environment variables → Production + Preview.\n' +
          '  Hostname only, e.g. imposter-party.account.workers.dev (no https://). No quotes.\n'
      )
    }
  }

  const release = releaseId()
  const given = (name: string) => process.env[name] ?? env[name]
  return {
    define: {
      __RELEASE__: JSON.stringify(release),
      'import.meta.env.VITE_PARTYKIT_HOST': JSON.stringify(embeddedPartyKitHost),
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), './src'),
      },
    },
    server: {
      // Discord URL override (localhost) still has to reach the party worker through the mapped `/party` path.
      // The worker rewrites `/party/parties/main/:room` to `/parties/main/:room`.
      proxy: {
        '/party': {
          target: 'http://127.0.0.1:1999',
          ws: true,
        },
      },
    },
    // No COOP/COEP here: `require-corp` can block dev-served CSS/JS unless every subresource sends CORP.
    // Cloudflare Pages: avoid `public/_redirects` with `/* /index.html 200` — CF applies redirects *before*
    // static files, so hashed `/assets/*.css` would get HTML and look “unstyled”. Without a root `404.html`,
    // Pages already treats the site as an SPA (deep links fall through to the app).
    plugins: [
      tailwindcss(),
      discordTokenDevPlugin(env),
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      startPlugin(),
      toyPlugin(),
      noticesPlugin(),
      offlinePlugin(release),
      pagesPlugin(),
      headersPlugin({
        party: embeddedPartyKitHost,
        supabase: given('VITE_SUPABASE_URL'),
        token: given('VITE_DISCORD_TOKEN_URL'),
        plausible: given('VITE_PLAUSIBLE_DOMAIN') ? given('VITE_PLAUSIBLE_SCRIPT_URL') || 'https://plausible.io' : undefined,
      }),
    ],
  }
})
