import { getSignedInSupabase } from './supabase-client'
import { dailyDate, TABLES_PER_DAY } from './daily'

const KEY = 'imposter-daily'
const KEEP_DAYS = 400
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Progress in this browser: today's picks and every finished day. */
export type DailySave = { date: string; picks: number[]; days: string[] }

const dates = (raw: unknown) =>
  Array.isArray(raw) ? raw.filter((d): d is string => typeof d === 'string' && DATE.test(d)) : []

export function loadDaily(today = dailyDate()): DailySave {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<DailySave>
    const picks = Array.isArray(saved.picks)
      ? saved.picks.filter((p) => Number.isInteger(p) && p >= 0 && p <= 4).slice(0, TABLES_PER_DAY)
      : []
    return { date: today, picks: saved.date === today ? picks : [], days: dates(saved.days) }
  } catch {
    return { date: today, picks: [], days: [] }
  }
}

export function saveDaily(save: DailySave): void {
  try {
    const days = [...new Set(save.days)].sort().slice(-KEEP_DAYS)
    window.localStorage.setItem(KEY, JSON.stringify({ ...save, days }))
  } catch {
    /* private mode */
  }
}

/**
 * For signed-in players: store today's result when there is one, and return
 * every day on their account. Null for guests and when the account cannot be
 * reached; the browser's own days still count then.
 */
export async function syncDaily(result?: { date: string; score: number }): Promise<string[] | null> {
  const supabase = await getSignedInSupabase()
  if (!supabase) return null
  const { data: session } = await supabase.auth.getSession()
  const uid = session.session?.user?.id
  if (!uid) return null
  if (result) {
    const { error } = await supabase
      .from('daily_results')
      .upsert(
        { user_id: uid, puzzle_date: result.date, score: result.score },
        { onConflict: 'user_id,puzzle_date', ignoreDuplicates: true }
      )
    if (error) console.warn('[daily_results]', error.message)
  }
  const { data, error } = await supabase
    .from('daily_results')
    .select('puzzle_date')
    .order('puzzle_date', { ascending: false })
    .limit(KEEP_DAYS)
  if (error) return null
  return dates(data.map((row) => row.puzzle_date))
}
