/** What a page may say about its speed. Must match the checks in supabase/migrations/025_page_speed.sql. */
export const SPEED_SCREENS = ['landing', 'lobby', 'game', 'other'] as const
export type SpeedScreen = (typeof SPEED_SCREENS)[number]
export type SpeedDevice = 'computer' | 'phone' | 'weak'
export type SpeedGrade = 'good' | 'fair' | 'poor'

/**
 * Up to the first number is good, above the second is poor.
 * The first three are Google's own limits. SEAT is ours: from opening the game to sitting at a table.
 */
export const SPEED_LIMITS = {
  LCP: [2_500, 4_000],
  INP: [200, 500],
  CLS: [0.1, 0.25],
  SEAT: [4_000, 8_000],
} as const satisfies Record<string, readonly [number, number]>
export type SpeedMetric = keyof typeof SPEED_LIMITS

export const gradeOf = (metric: SpeedMetric, value: number): SpeedGrade =>
  value <= SPEED_LIMITS[metric][0] ? 'good' : value <= SPEED_LIMITS[metric][1] ? 'fair' : 'poor'

export type SpeedReport = { device: SpeedDevice; place: 'web' | 'discord'; seen: string[] }

const LINE = new RegExp(`^(${Object.keys(SPEED_LIMITS).join('|')}):(${SPEED_SCREENS.join('|')}):(good|fair|poor)$`)

/** A browser's report, trusted for nothing. */
export function readSpeed(raw: string): SpeedReport | null {
  if (raw.length > 500) return null
  try {
    const x = JSON.parse(raw) as Record<string, unknown> | null
    const device = (['computer', 'phone', 'weak'] as const).find((d) => d === x?.device)
    if (!x || !device || !Array.isArray(x.seen)) return null
    const seen = x.seen.filter((line): line is string => typeof line === 'string' && LINE.test(line)).slice(0, 4)
    return seen.length ? { device, place: 'discord', seen } : null
  } catch {
    return null
  }
}
