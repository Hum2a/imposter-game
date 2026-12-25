import { useEffect, useState, useSyncExternalStore } from 'react'

import { thisDevice } from '@/lib/device'
import { fileFor, laterFiles, nextFile } from '@/lib/later-screens'
import type { Phase } from '@/types/game'

const files = laterFiles({
  round: () => import('@/screens/round'),
  reveal: () => import('@/screens/Reveal'),
})

/** The screens that have arrived. */
export const screens = files.here

/** The phase to show: the real one as soon as its screen is here, and until then the last one. Null at the very start. */
export function useReadyPhase(phase: Phase | undefined): Phase | null {
  const arrived = useSyncExternalStore(files.subscribe, files.arrived)
  const [shown, setShown] = useState<Phase | null>(null)
  const [failed, setFailed] = useState<unknown>(null)
  const file = phase ? fileFor(phase) : null
  const ready = phase !== undefined && (file === null || arrived.includes(file))

  if (ready && shown !== phase) setShown(phase)

  useEffect(() => {
    if (!file) return
    let gone = false
    files.fetchNow(file).catch((e: unknown) => !gone && setFailed(e))
    return () => {
      gone = true
    }
  }, [file])

  // Somebody saving data waits a moment instead, and never pays for a screen they don't reach.
  useEffect(() => {
    const next = phase && nextFile(phase)
    if (!next || thisDevice().saveData) return
    const early = () => void files.fetchNow(next).catch(() => {})
    if (!('requestIdleCallback' in window)) {
      const id = setTimeout(early, 500)
      return () => clearTimeout(id)
    }
    const id = requestIdleCallback(early)
    return () => cancelIdleCallback(id)
  }, [phase])

  if (failed) throw failed
  return ready ? phase : shown
}
