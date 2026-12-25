import { DurableObject } from 'cloudflare:workers'
import { isOff, refreshFlags, type FlagsEnv } from './flags'
import {
  emptyTableList,
  isBlocked,
  listTables,
  putTable,
  reportPerson,
  REPORT_REASONS,
  reportTable,
  tidy,
  type PublicTable,
  type TableListData,
} from './table-list'

const STORAGE_LIST = 'tables:v1'
const STORAGE_SALT = 'tables:salt'

/** One object holds the whole list. Rooms call it directly; browsers go through `handleTables`. */
export class TableDirectory extends DurableObject {
  /** A list saved by an older version may lack newer fields. */
  private async load(): Promise<TableListData> {
    return tidy({ ...emptyTableList(), ...(await this.ctx.storage.get<Partial<TableListData>>(STORAGE_LIST)) }, Date.now())
  }

  private async change<T>(work: (data: TableListData) => T): Promise<T> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const data = await this.load()
      const result = work(data)
      await this.ctx.storage.put(STORAGE_LIST, data)
      return result
    })
  }

  put(code: string, table: PublicTable | null): Promise<boolean> {
    return this.change((data) => putTable(data, code, table, Date.now()))
  }

  async list(): Promise<PublicTable[]> {
    return listTables(await this.load())
  }

  /** Ids are kept only like this, so the list never holds an address. */
  private async scramble(ids: readonly string[]): Promise<string[]> {
    let salt = await this.ctx.storage.get<string>(STORAGE_SALT)
    if (!salt) {
      salt = crypto.randomUUID()
      await this.ctx.storage.put(STORAGE_SALT, salt)
    }
    return Promise.all(
      ids.map(async (id) => {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + id))
        return [...new Uint8Array(hash).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
      })
    )
  }

  async report(code: string, address: string, reason: string): Promise<'ok' | 'unknown' | 'limit'> {
    const [who] = (await this.scramble([address])) as [string]
    const result = await this.change((data) => reportTable(data, { code, who, reason }, Date.now()))
    if (result === 'ok') console.warn(JSON.stringify({ event: 'table_report', code, reason }))
    return result
  }

  /** From a room, about somebody at its table. True when that person is now blocked. */
  async reportPlayer(report: { code: string; who: string; target: string[]; reason: string; seen: object }): Promise<boolean> {
    const [who, ...target] = (await this.scramble([report.who, ...report.target])) as [string, ...string[]]
    const result = await this.change((data) => reportPerson(data, { code: report.code, who, target }, Date.now()))
    if (result !== 'limit') {
      console.warn(JSON.stringify({ event: 'player_report', code: report.code, reason: report.reason, result, ...report.seen }))
    }
    return result === 'blocked'
  }

  async isBlocked(ids: string[]): Promise<boolean> {
    const scrambled = await this.scramble(ids)
    return isBlocked(await this.load(), scrambled, Date.now())
  }
}

export type TablesEnv = FlagsEnv & {
  Tables?: DurableObjectNamespace<TableDirectory>
  /** "false" closes the public list at once, without touching any table. */
  PUBLIC_TABLES?: string
}

/** The list, or null when public tables are switched off here. */
export const tableDirectory = (env: TablesEnv) =>
  env.Tables && env.PUBLIC_TABLES !== 'false' && !isOff(env, 'public_tables') ? env.Tables.get(env.Tables.idFromName('all')) : null

const HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
}

/** `GET /tables` and `POST /tables/report`. Null for any other address. */
export async function handleTables(request: Request, env: TablesEnv): Promise<Response | null> {
  const { pathname } = new URL(request.url)
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: HEADERS })
  if (pathname !== '/tables' && pathname !== '/tables/report') return null
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS })
  await refreshFlags(env)
  const tables = tableDirectory(env)
  if (!tables) return reply({ on: false, tables: [] })
  if (pathname === '/tables') {
    if (request.method !== 'GET') return reply({ error: 'method' }, 405)
    return reply({ on: true, tables: await tables.list() })
  }
  if (request.method !== 'POST') return reply({ error: 'method' }, 405)
  const raw = await request.text()
  let body: { code?: unknown; reason?: unknown } | null = null
  try {
    if (raw.length <= 200) body = JSON.parse(raw)
  } catch {
    /* answered below */
  }
  const reason = REPORT_REASONS.find((r) => r === body?.reason)
  if (typeof body?.code !== 'string' || !/^[A-Z0-9]{4,16}$/.test(body.code) || !reason) return reply({ error: 'bad' }, 400)
  const result = await tables.report(body.code, request.headers.get('CF-Connecting-IP') ?? 'local', reason)
  return reply({ result }, { ok: 200, unknown: 404, limit: 429 }[result])
}
