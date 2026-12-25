import { createHash } from 'node:crypto'
import type { Plugin } from 'vite'
import { START_SCRIPT } from './src/lib/themes.ts'
import { toy } from './vite-plugin-toy.ts'

const LOCAL = /^(localhost|127\.0\.0\.1)(:|$)/
const web = (address: string | undefined) => {
  try {
    return address?.trim() ? [new URL(address.trim()).origin] : []
  } catch {
    return []
  }
}

export type Addresses = { party: string; supabase?: string; token?: string; plausible?: string }

/** The headers for every page. Only the addresses this build really uses are allowed. See docs/SECURITY_HEADERS.md. */
export function securityHeaders(to: Addresses, inlineScripts: readonly string[] = []): Record<string, string> {
  const party = to.party && (LOCAL.test(to.party) ? [`http://${to.party}`, `ws://${to.party}`] : [`https://${to.party}`, `wss://${to.party}`])
  const plausible = web(to.plausible)
  const hashes = inlineScripts.map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
  const policy: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", ...hashes, ...plausible],
    // Positions, colours and animations are set on the elements themselves.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https://cdn.discordapp.com'],
    'font-src': ["'self'", 'data:'],
    'media-src': ["'self'", 'blob:'],
    'connect-src': ["'self'", ...party, ...web(to.supabase), ...web(to.token), ...plausible],
    'worker-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'self'", 'https://discord.com', 'https://*.discord.com', 'https://*.discordsays.com'],
  }
  return {
    'Content-Security-Policy': Object.entries(policy).map(([name, from]) => `${name} ${[...new Set(from)].join(' ')}`).join('; '),
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  }
}

/** How long browsers keep each kind of file. Everything else is Cloudflare's default: keep it, but ask first. See docs/CACHING.md. */
export const CACHING: Record<string, string> = {
  // Their names change with their contents.
  '/assets/*': 'public, max-age=31536000, immutable',
  '/sw.js': 'no-cache',
}

/** The theme, set before the first paint, and the About page's little toy, whose sandboxed frame follows this page's rules. */
async function inlineScripts(): Promise<string[]> {
  // Browsers turn Windows line endings into plain ones before they check a script.
  const { frame, still } = await toy()
  return [START_SCRIPT, ...[...`${frame.srcDoc}${still}`.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!.replace(/\r\n?/g, '\n'))].filter((code, i, all) => all.indexOf(code) === i)
}

/** Writes dist/_headers for Cloudflare Pages, and sends the same from `vite preview` so the browser tests run under it. */
export function headersPlugin(to: Addresses): Plugin {
  return {
    name: 'security-headers',
    async generateBundle() {
      const lines = Object.entries(securityHeaders(to, await inlineScripts())).map(([name, value]) => `  ${name}: ${value}`)
      this.emitFile({ type: 'asset', fileName: '_headers', source: ['/*', ...lines, ...Object.entries(CACHING).flatMap(([path, value]) => [path, `  Cache-Control: ${value}`]), ''].join('\n') })
      // Without this, a file that is gone comes back as the front page, and gets kept as if it were a script.
      this.emitFile({ type: 'asset', fileName: 'assets/404.html', source: '<!doctype html><title>Gone</title><p>This file is gone. Reload the page.' })
    },
    async configurePreviewServer(server) {
      const headers = securityHeaders(to, await inlineScripts())
      server.middlewares.use((_req, res, next) => {
        for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
        next()
      })
    },
  }
}
