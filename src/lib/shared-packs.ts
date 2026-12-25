import { getSupabase } from './supabase-client'
import { textFailsProfanityFilter } from '../../server/src/word-profanity.ts'
import { pairIssue, type WordPair } from './paste-word-pairs'

/** Must match the checks in supabase/migrations/014_shared_word_packs.sql. */
export const SHARED_MIN_PAIRS = 3
export const SHARED_MAX_PAIRS = 200
const CODE = /^[BCDFGHJKLMNPQRSTVWXZ23456789]{8}$/

export type SharedPack = { code: string; name: string; pairs: WordPair[]; mine: boolean }
export type ShareError =
  | 'unavailable'
  | 'badCode'
  | 'notFound'
  | 'signIn'
  | 'name'
  | 'tooFew'
  | 'tooMany'
  | 'rude'
  | 'limit'

/** Accepts a code however it was typed, or a whole link. Null when it cannot be one. */
export function readPackCode(raw: string): string | null {
  const fromLink = /[?&]pack=([^&#\s]+)/.exec(raw)?.[1]
  const code = (fromLink ?? raw).toUpperCase().replace(/[\s-]/g, '')
  return CODE.test(code) ? code : null
}

export const showPackCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`
export const packLink = (code: string) =>
  `${window.location.origin}/play?pack=${showPackCode(code)}`

/** The code in the address bar, once. It is removed so room invites do not carry it. */
export function takePackCodeFromUrl(): string | null {
  const url = new URL(window.location.href)
  const raw = url.searchParams.get('pack')
  if (raw === null) return null
  url.searchParams.delete('pack')
  window.history.replaceState(window.history.state, '', url)
  return readPackCode(raw)
}

/** Shared packs are public, so rude pairs are refused here and in the database. */
export function shareProblem(name: string, pairs: WordPair[]): ShareError | null {
  if (!name.trim()) return 'name'
  if (pairs.length < SHARED_MIN_PAIRS) return 'tooFew'
  if (pairs.length > SHARED_MAX_PAIRS) return 'tooMany'
  if (textFailsProfanityFilter(name)) return 'rude'
  return pairs.some((p) => pairIssue(p.crew, p.imposter) === 'rude') ? 'rude' : null
}

type Reply<T> = { ok: true; value: T } | { ok: false; error: ShareError }

async function call<T>(fn: string, args: Record<string, unknown>): Promise<Reply<T>> {
  const supabase = await getSupabase()
  if (!supabase) return { ok: false, error: 'unavailable' }
  try {
    const { data, error } = await supabase.rpc(fn, args)
    if (!error) return { ok: true, value: data as T }
    const known = /^share:(\w+)$/.exec(error.message)?.[1]
    if (!known) console.warn('[shared_word_packs]', error.message)
    return { ok: false, error: (known as ShareError | undefined) ?? 'unavailable' }
  } catch (e) {
    console.warn('[shared_word_packs]', e)
    return { ok: false, error: 'unavailable' }
  }
}

export async function sharePack(name: string, pairs: WordPair[]): Promise<Reply<string>> {
  const problem = shareProblem(name, pairs)
  if (problem) return { ok: false, error: problem }
  const supabase = await getSupabase()
  const { data } = (await supabase?.auth.getSession()) ?? {}
  if (supabase && !data?.session) return { ok: false, error: 'signIn' }
  return call<string>('share_word_pack', { p_name: name.trim(), p_pairs: pairs })
}

export async function fetchSharedPack(rawCode: string): Promise<Reply<SharedPack>> {
  const code = readPackCode(rawCode)
  if (!code) return { ok: false, error: 'badCode' }
  const reply = await call<Omit<SharedPack, 'code'> | null>('get_shared_pack', { p_code: code })
  if (!reply.ok) return reply
  if (!reply.value || !Array.isArray(reply.value.pairs)) return { ok: false, error: 'notFound' }
  return { ok: true, value: { ...reply.value, code } }
}

export const reportSharedPack = (code: string) =>
  call<boolean>('report_shared_pack', { p_code: code })
export const removeSharedPack = (code: string) =>
  call<boolean>('remove_shared_pack', { p_code: code })
