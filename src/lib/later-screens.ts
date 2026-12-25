import type { Phase } from '../types/game'

type Loaders = Record<string, () => Promise<unknown>>

/** Files that are fetched before they are needed, and handed over without a wait once they are here. */
export function laterFiles<L extends Loaders>(loaders: L) {
  type Name = keyof L & string
  const here: { [K in Name]?: Awaited<ReturnType<L[K]>> } = {}
  const coming = new Map<Name, Promise<void>>()
  const listeners = new Set<() => void>()
  let arrived: readonly Name[] = []
  return {
    here,
    arrived: () => arrived,
    subscribe(l: () => void) {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    fetchNow(name: Name): Promise<void> {
      const already = coming.get(name)
      if (already) return already
      const file = loaders[name]!().then(
        (m) => {
          here[name] = m as Awaited<ReturnType<L[Name]>>
          arrived = [...arrived, name]
          listeners.forEach((l) => l())
        },
        (e: unknown) => {
          // The next try may work.
          coming.delete(name)
          throw e
        }
      )
      coming.set(name, file)
      return file
    },
  }
}

/** The lobby is in the main file, since everybody starts there. */
export const fileFor = (phase: Phase): 'round' | 'reveal' | null => (phase === 'lobby' ? null : phase === 'reveal' ? 'reveal' : 'round')

/** What to fetch while the table is busy with something else. */
export const nextFile = (phase: Phase): 'round' | 'reveal' | null => (phase === 'lobby' ? 'round' : phase === 'reveal' ? null : 'reveal')
