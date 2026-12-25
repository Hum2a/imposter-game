import { useState, type ComponentProps, type ComponentType } from 'react'

import { Button } from '@/components/ui/button'

type OnDemandProps = ComponentProps<typeof Button> & {
  /** Fetches the real button with its panel already open. */
  load: () => Promise<{ default: ComponentType }>
}

/** A button whose panel is only fetched when somebody reaches for it. */
export function OnDemand({ load, ...button }: OnDemandProps) {
  const [Panel, setPanel] = useState<ComponentType | null>(null)
  if (Panel) return <Panel />
  const early = () => void load().catch(() => {})
  return (
    <Button
      type="button"
      aria-haspopup="dialog"
      aria-expanded={false}
      onPointerEnter={early}
      onFocus={early}
      onClick={() => void load().then((m) => setPanel(() => m.default), () => {})}
      {...button}
    />
  )
}
