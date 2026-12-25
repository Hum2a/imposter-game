import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { AUTH_OPTIONS } from './auth-options'

/** The heavy part, in a file of its own. Only `supabase-client.ts` may load it. */
export const openSupabase = (url: string, key: string): SupabaseClient =>
  createClient(url, key, {
    // Without this, a database that hangs keeps a screen waiting for ever.
    global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) }) },
    auth: AUTH_OPTIONS,
  })
