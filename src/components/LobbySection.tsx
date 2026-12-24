import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type LobbySectionProps = {
  title: string
  /** What is set inside, so most hosts never need to open it. */
  hint?: string
  defaultOpen?: boolean
  children: ReactNode
}

/** A lobby section that starts closed. */
export function LobbySection({ title, hint, defaultOpen = false, children }: LobbySectionProps) {
  const details = useRef<HTMLDetailsElement>(null)
  // Opened once, then the browser owns it, so the host can close it again.
  useEffect(() => {
    if (defaultOpen && details.current) details.current.open = true
  }, [defaultOpen])
  return (
    <details
      ref={details}
      className="group w-full rounded-lg border border-border bg-card"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg px-4 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-semibold text-foreground">{title}</span>
        {hint ? <span className="min-w-0 truncate text-sm text-muted-foreground">{hint}</span> : null}
        <ChevronDown
          aria-hidden
          className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="space-y-3 border-t border-border p-4">{children}</div>
    </details>
  )
}
