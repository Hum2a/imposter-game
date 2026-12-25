import { useEffect, useState, type ReactNode } from 'react'

import ClickSpark from '@/components/ClickSpark'
import { usePlain } from '@/lib/comfort'

function useDarkTheme() {
  const [dark, setDark] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  )
  useEffect(() => {
    const sync = () => setDark(document.documentElement.classList.contains('dark'))
    const obs = new MutationObserver(sync)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

/**
 * The room every screen sits in: a lamp over the table, the theme's cloth, and a spark on each press.
 * Plain CSS, so a phone spends its frames on the game. See docs/EFFECTS.md.
 */
export function GameAtmosphere({ children }: { children: ReactNode }) {
  const dark = useDarkTheme()
  const plain = usePlain()
  return (
    <ClickSpark
      className="flex min-h-svh flex-1 flex-col"
      sparkColor={dark ? ['#f2c838', '#f87171', '#fef9c3'] : ['#0f6b45', '#b91c1c', '#b7860b']}
      shape="star"
      sparkCount={10}
      disabled={plain}
    >
      <div className="table-lamp pointer-events-none fixed inset-0 -z-raised" aria-hidden />
      {children}
    </ClickSpark>
  )
}
