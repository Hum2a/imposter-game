import { DurableObject } from 'cloudflare:workers'
import {
  emptyTableList,
  listTables,
  putTable,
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
  private async change<T>(work: (data: TableListData) => T): Promise<T> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const data = tidy((await this.ctx.storage.get<TableListData>(STORAGE_LIST)) ?? emptyTableList(), Date.now())
      const result = work(data)
      await this.ctx.storage.put(STORAGE_LIST, data)
      return result
    })
  }

  put(code: string, table: PublicTable | null): Promise<boolean> {
    return this.change((data) => putTable(data, code, table, Date.now()))
  }

  async list(): Promise<PublicTable[]> {
    const data = (await this.ctx.storage.get<TableListData>(STORAGE_LIST)) ?? emptyTableList()
    return listTables(tidy(data, Date.now()))
  }

  async report(code: string, address: string, reason: string): Promise<'ok' | 'unknown' | 'limit'> {
    let salt = await this.ctx.storage.get<string>(STORAGE_SALT)
    if (!salt) {
      salt = crypto.randomUUID()
      await this.ctx.storage.put(STORAGE_SALT, salt)
    }
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + address))
    const who = [...new Uint8Array(hash).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
    const result = await this.change((data) => reportTable(data, { code, who, reason }, Date.now()))
    if (result === 'ok') console.warn(JSON.stringify({ event: 'table_report', code, reason }))
    return result
  }
}

export type TablesEnv = {
  Tables?: DurableObjectNamespace<TableDirectory>
  /** "false" closes the public list at once, without touching any table. */
  PUBLIC_TABLES?: string
}

/** The list, or null when public tables are switched off here. */
export const tableDirectory = (env: TablesEnv) =>
  env.Tables && env.PUBLIC_TABLES !== 'false' ? env.Tables.get(env.Tables.idFromName('all')) : null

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
