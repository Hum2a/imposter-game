import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deleteMyData, myData } from '../src/lib/my-data.ts'

const box = (start: Record<string, string>) => {
  const map = new Map(Object.entries(start))
  return { get length() { return map.size }, key: (i: number) => [...map.keys()][i] ?? null, getItem: (k: string) => map.get(k) ?? null, removeItem: (k: string) => void map.delete(k), map }
}
let local = box({})
beforeEach(() => {
  local = box({ imposter_record: '{"rounds":[1]}', 'imposter-seat-key': 'open-sesame', imposter_name: 'Ada', i18nextLng: 'en', 'sb-abc-auth-token': 'key', other_site_thing: 'x' })
  Object.assign(globalThis, { localStorage: local, sessionStorage: box({ imposter_funnel: '{}' }) })
})
const calls: string[] = []
const online = (error: Error | null) =>
  ({ rpc: async (name: string) => (calls.push(name), { data: { profile: 'Ada' }, error }), auth: { signOut: async () => void calls.push('signOut') } }) as unknown as SupabaseClient

test('the file has the browser part and the online part, and no keys', async () => {
  const file = JSON.parse(await myData(online(null), new Date(0))) as Record<string, unknown>
  assert.deepEqual(file, { made_at: '1970-01-01T00:00:00.000Z', this_browser: { imposter_record: { rounds: [1] }, imposter_name: 'Ada', i18nextLng: 'en', imposter_funnel: {} }, online_account: { profile: 'Ada' } })
  await assert.rejects(myData(online(new Error('down'))), /down/)
  assert.equal((JSON.parse(await myData(null)) as { online_account: null }).online_account, null)
})

test('deleting takes the account first, and keeps everything if that fails', async () => {
  await assert.rejects(deleteMyData(online(new Error('down'))), /down/)
  assert.equal(local.map.size, 6)
  calls.length = 0
  await deleteMyData(online(null))
  assert.deepEqual(calls, ['delete_my_account', 'signOut'])
  assert.deepEqual([...local.map.keys()], ['other_site_thing'])
})
