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
      sparkColor={dark ? ['#f2c838', '#f87171', '#fef9c3'] : ['#0f6b45', '#b91c1c', '#b7860b']}
      shape="star"
      sparkCount={10}
    >
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden>
        <Aurora
          className="absolute inset-0"
          lightMode={!dark}
          colorStops={dark ? ['#0b3b28', '#8a6a12', '#14532d'] : ['#9fd8b4', '#fdf3c4', '#b7e4c7']}
          mouseInteraction
          speed={0.6}
          brightness={dark ? 1 : 1.15}
        />
        {particles ? (
          <Particles
            className="absolute inset-0 opacity-70"
            particleCount={48}
            particleColors={dark ? ['#f2c838', '#f87171', '#fef9c3'] : ['#0f6b45', '#b91c1c', '#b7860b']}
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
