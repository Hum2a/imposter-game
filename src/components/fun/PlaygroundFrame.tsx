import { useEffect, useState } from 'react'
import { getSpecimenFrameProps } from '@hum2a/playground'

type FrameProps = {
  title: string
  sandbox: string
  width: number
  height: number
  srcDoc: string
}

/**
 * Sandboxed specimen from @hum2a/playground.
 * The package exports HTML/CSS/JS specimens and iframe props, not React components,
 * and its docs forbid injecting that source into the host page.
 */
export function PlaygroundFrame({
  id,
  className,
}: {
  id: string
  className?: string
}) {
  const [frame, setFrame] = useState<FrameProps | null>(null)

  useEffect(() => {
    let cancelled = false
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    void getSpecimenFrameProps(id, { forceReducedMotion: reduced }).then((next) => {
      if (!cancelled) setFrame(next ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [id])

  if (!frame) {
    return <div className={className} aria-hidden style={{ minHeight: 160 }} />
  }

  return (
    <iframe
      className={className}
      title={frame.title}
      sandbox={frame.sandbox}
      width={frame.width}
      height={frame.height}
      srcDoc={frame.srcDoc}
      loading="lazy"
      style={{ maxWidth: '100%', border: 0, borderRadius: 16 }}
    />
  )
}
