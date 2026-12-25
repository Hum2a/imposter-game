import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** A message at the foot of the screen. Several stack up, the newest lowest, and none covers another. Empty until there is something to say. */
export function Toast({ children }: { children: ReactNode }) {
  return createPortal(
    <div role="status" className="flex w-full justify-center empty:hidden">
      {children}
    </div>,
    document.getElementById('toasts') ?? document.body
  )
}
