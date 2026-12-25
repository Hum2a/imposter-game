import type { CountEnv } from './table-count'
import { PROTOCOL } from './protocol'

/** Things that can be switched off without a deploy (docs/FLAGS.md). Everything is on unless told otherwise. */
export const FLAGS = ['effects', 'public_tables', 'friends', 'analytics', 'replays', 'special_modes'] as const
export type Flag = (typeof FLAGS)[number]

export type FlagsEnv = CountEnv & {
  /** Names with commas between. Works without the database, but needs a deploy. */
  FLAGS_OFF?: string
  /** The commit this worker was built from. */
  RELEASE?: string
}

const KEEP_MS = 60_000
let known: Flag[] = []
let askedAt = -Infinity

const flagsIn = (names: unknown): Flag[] => (Array.isArray(names) ? FLAGS.filter((f) => names.includes(f)) : [])

async function ask(env: FlagsEnv): Promise<void> {
  try {
    const res = await fetch(`${env.SUPABASE_URL!.trim()}/rest/v1/rpc/flags_off`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: env.SUPABASE_PUBLISHABLE_KEY!.trim() },
      body: '{}',
      signal: AbortSignal.timeout(1_500),
    })
    if (res.ok) known = flagsIn(await res.json())
    else await res.body?.cancel()
  } catch {
    /* The last answer stands. */
  }
}

/** Asks the database at most once a minute. */
export function refreshFlags(env: FlagsEnv, now = Date.now()): Promise<void> {
  if (!env.SUPABASE_URL?.trim() || !env.SUPABASE_PUBLISHABLE_KEY?.trim()) return Promise.resolve()
  // Not shared between requests: a Worker drops a lookup when the request that began it ends.
  if (now - askedAt < KEEP_MS) return Promise.resolve()
  askedAt = now
  return ask(env)
}

export const offNow = (env: FlagsEnv): Flag[] => {
  const here = flagsIn(env.FLAGS_OFF?.split(',').map((name) => name.trim()))
  return FLAGS.filter((f) => here.includes(f) || known.includes(f))
}

/** From the last answer, so a table never waits. Looks again in the background. */
export function isOff(env: FlagsEnv, flag: Flag): boolean {
  void refreshFlags(env)
  return offNow(env).includes(flag)
}

/** `GET /status`: which version this is and what is switched off. */
export async function handleStatus(request: Request, env: FlagsEnv): Promise<Response | null> {
  if (!/^(\/party)?\/status$/.test(new URL(request.url).pathname)) return null
  await refreshFlags(env)
  return Response.json(
    { ok: true, release: env.RELEASE ?? 'unknown', protocol: PROTOCOL, off: offNow(env) },
    { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' } }
  )
}
