import { cn } from '@/lib/utils'

/** Holds the place of something on its way. Give it the size of the real thing, so nothing jumps. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden data-slot="skeleton" className={cn('block rounded-md bg-foreground/10 motion-safe:animate-pulse', className)} />
}
