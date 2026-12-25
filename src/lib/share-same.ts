/**
 * `next`, but with every part that did not change taken from `prev`, so a component that shows an unchanged player
 * sees the same object and does not draw again. Only for plain JSON, which is all the game server sends.
 */
export function shareSame<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return next
  if (typeof prev !== 'object' || typeof next !== 'object' || prev === null || next === null) return next
  if (Array.isArray(prev) !== Array.isArray(next)) return next
  const before = prev as Record<string, unknown>
  const after = next as Record<string, unknown>
  const keys = Object.keys(after)
  let same = keys.length === Object.keys(before).length
  const mixed: Record<string, unknown> = Array.isArray(next) ? ([] as unknown as Record<string, unknown>) : {}
  for (const key of keys) {
    mixed[key] = shareSame(before[key], after[key])
    same &&= key in before && Object.is(mixed[key], before[key])
  }
  return (same ? prev : mixed) as T
}
