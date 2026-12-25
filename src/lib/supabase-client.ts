import type { SupabaseClient } from '@supabase/supabase-js'
import { databaseAddress } from './database-address'
import { hasSignIn } from './saved-sign-in'

let client: Promise<SupabaseClient> | null = null

export function isSupabaseConfigured(): boolean {
  return databaseAddress() !== null
}

/** Fetches the database kit the first time somebody needs it. Most players never do. */
export async function getSupabase(): Promise<SupabaseClient | null> {
  const database = databaseAddress()
  if (!database) return null
  client ??= import('./supabase-open').then((m) => m.openSupabase(database.url, database.key))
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
