import { LANGUAGES, type Language } from '../i18n/languages.ts'
import { gameServerUrl } from './room-preview.ts'

/** Same as PUBLIC_SEATS in server/src/table-list.ts. */
export const PUBLIC_SEATS = 10
export const REPORT_REASONS = ['names', 'chat', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export type TableLanguage = Language

export type PublicTable = {
  code: string
  /** Empty when the name is not fit to print. */
  host: string
  players: number
  packId: string
  language: TableLanguage
  playing: boolean
}

export type TableListing = { status: 'ok'; tables: PublicTable[] } | { status: 'off' | 'failed' }

const isTable = (v: unknown): v is PublicTable => {
  const x = v as Partial<PublicTable> | null
  return (
    typeof x === 'object' &&
    x !== null &&
    typeof x.code === 'string' &&
    typeof x.host === 'string' &&
    typeof x.players === 'number' &&
    typeof x.packId === 'string' &&
    LANGUAGES.some((l) => l === x.language) &&
    typeof x.playing === 'boolean'
  )
}

export async function fetchTables(): Promise<TableListing> {
  const server = gameServerUrl()
  if (!server) return { status: 'off' }
  try {
    const res = await fetch(`${server}/tables`, { signal: AbortSignal.timeout(6_000) })
    if (!res.ok) return { status: 'failed' }
    const body = (await res.json()) as { on?: unknown; tables?: unknown }
    if (body.on !== true || !Array.isArray(body.tables)) return { status: 'off' }
    return { status: 'ok', tables: body.tables.filter(isTable) }
  } catch {
    return { status: 'failed' }
  }
}

export async function reportPublicTable(code: string, reason: ReportReason): Promise<boolean> {
  try {
    const res = await fetch(`${gameServerUrl()}/tables/report`, {
      method: 'POST',
      body: JSON.stringify({ code, reason }),
      signal: AbortSignal.timeout(6_000),
    })
    // Gone already is as good as reported.
    return res.ok || res.status === 404
  } catch {
    return false
  }
}

/** The best seat: waiting to start, with room, and the most people. */
export const quickSeat = (tables: readonly PublicTable[]): PublicTable | null =>
  tables
    .filter((t) => !t.playing && t.players < PUBLIC_SEATS)
    .reduce<PublicTable | null>((best, t) => (!best || t.players > best.players ? t : best), null)

/** `/play?public=1` opens a new table that lists itself. */
export const PUBLIC_QUERY = 'public'
