type Env = Partial<Record<'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY' | 'VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY' | 'VITE_SUPABASE_PUBLISHABLE_KEY', string>>

/** Where the database is, and its public key. Supabase has used three names for that key, so all of them count. */
export function databaseAddress(env: Env | undefined = import.meta.env): { url: string; key: string } | null {
  const url = env?.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = env?.VITE_SUPABASE_ANON_KEY?.trim() || env?.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() || env?.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  return url && key ? { url, key } : null
}
