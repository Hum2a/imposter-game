import { isOff, refreshFlags, type FlagsEnv } from './flags'
import { DurableObject } from 'cloudflare:workers'
import type { Replay } from './replay-data'

/** A shared replay lasts a week, then deletes itself. */
export const REPLAY_MS = 7 * 24 * 60 * 60_000

type Kept = { replay: Replay; expiresAt: number }

/** One object per shared round, named by a random id that only the link holds. */
export class SharedReplay extends DurableObject {
  async save(replay: Replay): Promise<number> {
    const expiresAt = Date.now() + REPLAY_MS
    await this.ctx.storage.put('replay', { replay, expiresAt } satisfies Kept)
    await this.ctx.storage.setAlarm(expiresAt)
    return expiresAt
  }

  async read(): Promise<Kept | null> {
    const kept = await this.ctx.storage.get<Kept>('replay')
    return kept && kept.expiresAt > Date.now() ? kept : null
  }

  async remove(): Promise<void> {
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll()
  }
}

export type ReplaysEnv = FlagsEnv & { Replays?: DurableObjectNamespace<SharedReplay> }

export const replayStore = (env: ReplaysEnv, id: string) => env.Replays?.get(env.Replays.idFromName(id)) ?? null

/** 128 random bits: the link is the only way in. */
export const newReplayId = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')

/** `GET /replays/<id>`. Null for any other address. */
export async function handleReplays(request: Request, env: ReplaysEnv): Promise<Response | null> {
  const { pathname } = new URL(request.url)
  if (!pathname.startsWith('/replays/')) return null
  const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
  await refreshFlags(env)
  const id = /^\/replays\/([0-9a-f]{32})$/.exec(pathname)?.[1]
  const kept = id && request.method === 'GET' && !isOff(env, 'replays') ? await replayStore(env, id)?.read() : null
  return kept ? Response.json(kept, { headers }) : Response.json({ error: 'gone' }, { status: 404, headers })
}
