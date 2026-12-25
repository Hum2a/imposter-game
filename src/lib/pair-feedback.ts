import { getSupabase } from './supabase-client'
import type { RoundReceipt } from '@/types/game'

/** Pass on the room's signed counts. It is only a hint for us, so failing quietly is fine. */
export async function savePairFeedback(receipt: RoundReceipt): Promise<void> {
  try {
    const { error } =
      (await (await getSupabase())?.rpc('record_pair_feedback', {
        p_payload: receipt.payload,
        p_signature: receipt.signature,
      })) ?? {}
    if (error) console.warn('[pair_feedback]', error.message)
  } catch (e) {
    console.warn('[pair_feedback]', e)
  }
}
