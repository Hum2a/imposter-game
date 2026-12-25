import type { SupabaseClient } from '@supabase/supabase-js'
import { hasSignIn } from './saved-sign-in'

let client: Promise<SupabaseClient> | null = null

function normalizedSupabaseUrl(): string {
  const raw = import.meta.env.VITE_SUPABASE_URL
  if (raw == null || typeof raw !== 'string') return ''
  return raw.trim().replace(/\/+$/, '')
}

/** Legacy JWT anon key, or newer dashboard “publishable” keys (Supabase UI / shadcn). */
function getSupabasePublishableKey(): string | undefined {
  const env = import.meta.env
  return (
    env.VITE_SUPABASE_ANON_KEY?.trim() ||
    env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  )
}

export function isSupabaseConfigured(): boolean {
  const url = normalizedSupabaseUrl()
  const key = getSupabasePublishableKey()
  return Boolean(url && key)
}

/** Fetches the database kit the first time somebody needs it. Most players never do. */
export async function getSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return null
  client ??= import('./supabase-open').then((m) => m.openSupabase(normalizedSupabaseUrl(), getSupabasePublishableKey()!))
  try {
    return await client
  } catch (e) {
    // The file did not arrive. The next try may work.
    client = null
    throw e
  }
}

/** For anything that only concerns signed-in players: null for guests, without fetching the kit. */
export async function getSignedInSupabase(): Promise<SupabaseClient | null> {
  try {
    return hasSignIn(window.localStorage, window.location) ? await getSupabase() : null
  } catch {
    return null
  }
}
