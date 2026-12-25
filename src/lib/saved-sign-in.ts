type Place = { search: string; hash: string }
type Keys = Pick<Storage, 'length' | 'key'>

const RETURNING = ['code', 'error', 'error_code', 'access_token', 'refresh_token']

/** A sign-in kept in this browser, or one coming back in the address. Without either there is nobody to look up. */
export function hasSignIn(storage: Keys, { search, hash }: Place): boolean {
  const params = [new URLSearchParams(search), new URLSearchParams(hash.replace(/^#/, ''))]
  if (params.some((p) => RETURNING.some((name) => p.has(name)))) return true
  for (let i = 0; i < storage.length; i++) if (/^sb-.+-auth-token/.test(storage.key(i) ?? '')) return true
  return false
}
