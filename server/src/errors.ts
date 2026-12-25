import { callDatabase, type CountEnv } from './table-count'
import { readClientReport, serverReport, type ErrorArea, type ErrorReport } from './error-report'

export type ErrorEnv = CountEnv & {
  /** The commit this worker was built from. Set by `scripts/deploy.mjs`. */
  RELEASE?: string
}

const save = (env: ErrorEnv, r: ErrorReport) =>
  callDatabase(env, 'record_error', { p_side: r.side, p_area: r.area, p_release: r.release, p_text: r.text, p_spot: r.spot })

/** One room failing must not take the table with it, and somebody has to hear about it. */
export function reportServerError(env: ErrorEnv, area: ErrorArea, error: unknown, table?: string): Promise<void> {
  const report = serverReport(area, error, env.RELEASE)
  console.error(JSON.stringify({ event: 'server_error', level: 'error', table, ...report }))
  return save(env, report)
}

/** `POST /errors` from the game's pages. */
export async function handleErrors(request: Request, env: ErrorEnv): Promise<Response | null> {
  if (!/^(\/party)?\/errors$/.test(new URL(request.url).pathname)) return null
  const headers = { 'Access-Control-Allow-Origin': '*' }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers })
  const report = readClientReport((await request.text()).slice(0, 2_001))
  if (!report) return new Response(null, { status: 400, headers })
  await save(env, report)
  return new Response(null, { status: 204, headers })
}
