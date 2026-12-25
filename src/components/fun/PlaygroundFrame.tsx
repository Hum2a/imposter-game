import toy from 'virtual:toy'

import { usePlain } from '@/lib/comfort'

/**
 * A piece of @hum2a/playground, put in while building (vite-plugin-toy.ts).
 * It is a page of its own and runs in a locked-in frame, never in ours.
 */
export function PlaygroundFrame({ className }: { className?: string }) {
  const { frame, still } = toy
  const plain = usePlain()
  return (
    <iframe
      className={className}
      title={frame.title}
      sandbox={frame.sandbox}
      width={frame.width}
      height={frame.height}
      srcDoc={plain ? still : frame.srcDoc}
      loading="lazy"
      style={{ maxWidth: '100%', border: 0, borderRadius: 16 }}
    />
  )
}
