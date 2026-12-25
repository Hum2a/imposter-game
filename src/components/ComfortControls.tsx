import { ComfortLabel } from '@/components/ComfortLabel'
import { OnDemand } from '@/components/OnDemand'

const load = () => import('./ComfortMenu')

/** How the game reads and moves on this device. */
export function ComfortControls() {
  return (
    <OnDemand load={load} variant="ghost" size="sm" className="min-h-11 gap-2 text-muted-foreground hover:text-foreground">
      <ComfortLabel />
    </OnDemand>
  )
}
