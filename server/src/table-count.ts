/**
 * How far tables get, counted here because Discord blocks a browser from telling anybody else.
 * Daily totals only: a step, web or Discord, how many played and which word pack.
 */
export const TABLE_STEPS = ['seated', 'start', 'clues', 'vote', 'finish', 'rematch'] as const
export type TableStep = (typeof TABLE_STEPS)[number]
export const TABLE_SIZES = ['any', '3-4', '5-6', '7-9', '10+'] as const
export type TableSize = (typeof TABLE_SIZES)[number]

export type TableCount = { done: TableStep[]; size: TableSize; pack: string }
export const newTableCount = (): TableCount => ({ done: [], size: 'any', pack: 'any' })

export type CountEnv = {
  /** Set by `scripts/deploy.mjs` from the VITE_ values. Without them nothing is counted. */
  SUPABASE_URL?: string
  SUPABASE_PUBLISHABLE_KEY?: string
}

const sizeOf = (players: number): TableSize => (players < 5 ? '3-4' : players < 7 ? '5-6' : players < 10 ? '7-9' : '10+')

type Seen = { phase: string; winner: string | null; players: number; packId: string | null }

/** Steps this table has newly reached. Each counts once until the table empties, and never without the ones before. */
export function newSteps(count: TableCount, seen: Seen): TableStep[] {
  const { phase, winner, players } = seen
  const reached =
    phase === 'lobby' ? (players >= 3 ? 1 : 0)
    : phase === 'clue_write' ? 2
    : phase === 'clue_reveal' || phase === 'discussion' ? 3
    : phase === 'reveal' ? (winner ? 5 : 0)
    : 4
  if (reached >= 2 && !count.done.includes('start')) {
    count.size = sizeOf(players)
    count.pack = seen.packId ?? 'own'
  }
  const steps: TableStep[] = TABLE_STEPS.slice(0, reached)
  if (phase === 'clue_write' && count.done.includes('finish')) steps.push('rematch')
  const fresh = steps.filter((s) => !count.done.includes(s))
  count.done.push(...fresh)
  return fresh
}

export async function callDatabase(env: CountEnv, name: string, body: object): Promise<void> {
  const url = env.SUPABASE_URL?.trim()
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key) return
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5_000),
    })
    await res.body?.cancel()
  } catch {
    /* a missed count is not worth troubling the table */
  }
}

export function sendSteps(env: CountEnv, steps: TableStep[], place: 'web' | 'discord', count: TableCount): void {
  for (const step of steps) {
    const early = step === 'seated'
    void callDatabase(env, 'count_table_step', {
      p_step: step,
      p_place: place,
      p_size: early ? 'any' : count.size,
      p_pack: early ? 'any' : count.pack,
    })
  }
}
