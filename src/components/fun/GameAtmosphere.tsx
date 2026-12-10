import { useEffect, useState, type ReactNode } from 'react'

import Aurora from '@/components/Aurora'
import ClickSpark from '@/components/ClickSpark'
import Particles from '@/components/Particles'
import SplashCursor from '@/components/SplashCursor'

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
 * Shared party backdrop. WebGL stays behind the UI (`pointer-events-none`).
 * The fluid cursor is marketing-only so a Discord iframe and a vote screen stay light.
 */
export function GameAtmosphere({
  children,
  splash = false,
  particles = false,
}: {
  children: ReactNode
  splash?: boolean
  particles?: boolean
}) {
  const dark = useDarkTheme()
  return (
    <ClickSpark
      className="flex min-h-svh flex-1 flex-col"
      sparkColor={dark ? ['#f5d0fe', '#67e8f9', '#fde68a'] : ['#7c3aed', '#0f766e', '#db2777']}
      shape="star"
      sparkCount={10}
    >
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
        <Aurora
          className="absolute inset-0"
          lightMode={!dark}
          colorStops={dark ? ['#1e1033', '#312e81', '#0f766e'] : ['#fde68a', '#c4b5fd', '#99f6e4']}
          mouseInteraction
          speed={0.6}
          brightness={dark ? 1 : 1.15}
        />
        {particles ? (
          <Particles
            className="absolute inset-0 opacity-70"
            particleCount={48}
            particleColors={dark ? ['#f5d0fe', '#67e8f9', '#fde68a'] : ['#7c3aed', '#0f766e', '#db2777']}
            shape="sparkle"
            speed={0.35}
            moveParticlesOnHover={false}
          />
        ) : null}
      </div>
      {splash ? <SplashCursor /> : null}
      {children}
    </ClickSpark>
  )
}
