import { callDatabase, type CountEnv } from './table-count'
import { readSpeed } from './speed-report'

/** `POST /speed`, only used inside Discord, where the page can't reach the database by itself. */
export async function handleSpeed(request: Request, env: CountEnv): Promise<Response | null> {
  if (!/^(\/party)?\/speed$/.test(new URL(request.url).pathname)) return null
  const headers = { 'Access-Control-Allow-Origin': '*' }
  if (request.method !== 'POST') return new Response(null, { status: 405, headers })
  const report = readSpeed((await request.text()).slice(0, 501))
  if (!report) return new Response(null, { status: 400, headers })
  await callDatabase(env, 'count_speed', { p_device: report.device, p_place: report.place, p_seen: report.seen })
  return new Response(null, { status: 204, headers })
}
