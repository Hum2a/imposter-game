import type { SupabaseClient } from '@supabase/supabase-js'

/** What this game keeps in the browser. The sign-in (`sb-…`) is a key, so it is never written into a file. */
const OURS = /^(imposter|i18nextLng$)/
const SIGN_IN = /^sb-/
type Box = Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>

const keysOf = (box: Box) => Array.from({ length: box.length }, (_, i) => box.key(i)!).filter(Boolean)

export function browserData(boxes: readonly Box[]): Record<string, unknown> {
  const found: Record<string, unknown> = {}
  for (const box of boxes) {
    for (const key of keysOf(box)) {
      // The seat key opens this player's chair.
      if (!OURS.test(key) || key === 'imposter-seat-key') continue
      const text = box.getItem(key)
      try {
        found[key] = JSON.parse(text ?? 'null')
      } catch {
        found[key] = text
      }
    }
  }
  return found
}

export function forgetBrowser(boxes: readonly Box[]): void {
  for (const box of boxes) for (const key of keysOf(box)) if (OURS.test(key) || SIGN_IN.test(key)) box.removeItem(key)
}

const boxes = () => [localStorage, sessionStorage]

/** Everything about this player, as text for a file. Fails rather than leaving the online part out quietly. */
export async function myData(supabase: SupabaseClient | null, now = new Date()): Promise<string> {
  let online: unknown = null
  if (supabase) {
    const { data, error } = await supabase.rpc('export_my_data')
    if (error) throw error
    online = data
  }
  return JSON.stringify({ made_at: now.toISOString(), this_browser: browserData(boxes()), online_account: online }, null, 2)
}

/** Deletes the online account, if there is one, then this browser's part. Nothing here goes if the account did not. */
export async function deleteMyData(supabase: SupabaseClient | null): Promise<void> {
  if (supabase) {
    const { error } = await supabase.rpc('delete_my_account')
    if (error) throw error
    await supabase.auth.signOut({ scope: 'local' })
  }
  forgetBrowser(boxes())
}
