import { useEffect, useRef } from 'react'

import { moodFor } from '@/lib/music'
import type { Phase } from '@/types/game'

import { cue, setMusic, startSound } from './engine'

/** Music for the phase, and a sound when the round moves on or somebody sits down. */
export function PhaseSounds({ phase, seats }: { phase: Phase; seats: number }) {
  const last = useRef({ phase, seats })

  useEffect(() => {
    startSound()
    return () => setMusic(null)
  }, [])

  useEffect(() => {
    const was = last.current
    last.current = { phase, seats }
    if (was.phase !== phase) {
      if (phase === 'reveal') cue('reveal')
      else if (phase !== 'lobby') cue('round')
    } else if (phase === 'lobby' && seats > was.seats) cue('join')
  }, [phase, seats])

  useEffect(() => {
    setMusic(moodFor(phase))
    if (phase !== 'reveal') return
    // Once the verdict has landed, the room relaxes.
    const id = setTimeout(() => setMusic('lounge'), 7000)
    return () => clearTimeout(id)
  }, [phase])

  return null
}
