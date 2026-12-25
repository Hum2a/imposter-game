/** The public table list, without any Cloudflare in it so tests can drive it. */

/** Same as LANGUAGES in src/i18n/languages.ts. */
export const TABLE_LANGUAGES = ['en', 'es', 'pt'] as const
export type TableLanguage = (typeof TABLE_LANGUAGES)[number]

/** What strangers see about a table. */
export type PublicTable = {
  code: string
  host: string
  players: number
  packId: string
  language: TableLanguage
  playing: boolean
}

type Listed = PublicTable & { seenAt: number }
export type TableListData = {
  tables: Record<string, Listed>
  /** Codes kept off the list after enough people reported them, and until when. */
  hidden: Record<string, number>
  /** One entry per reporter and table. `who` is a scrambled address, never the address. */
  reports: { code: string; who: string; reason: string; host: string; at: number }[]
}

/** A table is full for strangers here. Friends with the code can still sit down. */
export const PUBLIC_SEATS = 10
/** A table that stops checking in falls off. Rooms check in every REFRESH_MS. */
export const STALE_MS = 6 * 60_000
export const REFRESH_MS = 2 * 60_000
export const HIDE_MS = 24 * 60 * 60_000
export const REPORTS_TO_HIDE = 3
export const REPORT_REASONS = ['names', 'chat', 'other'] as const
const REPORTS_PER_PERSON = 10
const MAX_TABLES = 300
const MAX_REPORTS = 500

export const emptyTableList = (): TableListData => ({ tables: {}, hidden: {}, reports: [] })

const own = <T>(map: Record<string, T>, key: string): T | undefined => (Object.hasOwn(map, key) ? map[key] : undefined)

/** Forget whatever has run out. */
export function tidy(data: TableListData, now: number): TableListData {
  const keep = <T>(map: Record<string, T>, test: (v: T) => boolean) =>
    Object.fromEntries(Object.entries(map).filter(([, v]) => test(v)))
  return {
    tables: keep(data.tables, (t) => now - t.seenAt < STALE_MS),
    hidden: keep(data.hidden, (until) => until > now),
    reports: data.reports.filter((r) => now - r.at < HIDE_MS).slice(-MAX_REPORTS),
  }
}

/** A room checks in, or leaves with null. False when it is not on the list afterwards. */
export function putTable(data: TableListData, code: string, table: PublicTable | null, now: number): boolean {
  if (!table) {
    delete data.tables[code]
    return false
  }
  if (own(data.hidden, code)) return false
  if (!own(data.tables, code) && Object.keys(data.tables).length >= MAX_TABLES) return false
  data.tables[code] = { ...table, code, seenAt: now }
  return true
}

/** Tables with room first, then the fullest, so new people fill seats. */
export function listTables(data: TableListData): PublicTable[] {
  const open = (t: PublicTable) => Number(!t.playing && t.players < PUBLIC_SEATS)
  return Object.values(data.tables)
    .sort((a, b) => open(b) - open(a) || b.players - a.players || a.code.localeCompare(b.code))
    .slice(0, 50)
    .map(({ code, host, players, packId, language, playing }) => ({ code, host, players, packId, language, playing }))
}

/** One person's report. Enough different people hide the table. */
export function reportTable(
  data: TableListData,
  report: { code: string; who: string; reason: string },
  now: number
): 'ok' | 'unknown' | 'limit' {
  const table = own(data.tables, report.code)
  if (!table) return own(data.hidden, report.code) ? 'ok' : 'unknown'
  if (data.reports.filter((r) => r.who === report.who).length >= REPORTS_PER_PERSON) return 'limit'
  if (!data.reports.some((r) => r.code === report.code && r.who === report.who)) {
    data.reports.push({ ...report, host: table.host, at: now })
  }
  if (new Set(data.reports.filter((r) => r.code === report.code).map((r) => r.who)).size >= REPORTS_TO_HIDE) {
    data.hidden[report.code] = now + HIDE_MS
    delete data.tables[report.code]
  }
  return 'ok'
}
