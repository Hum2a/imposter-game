import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { OnDemand } from '@/components/OnDemand'
import { setSoundSettings, useSoundSettings } from '@/lib/sound-settings'

const load = () => import('./SoundMenu')

export function SoundControls() {
  const { t } = useTranslation()
  const { on } = useSoundSettings()
  const Icon = on ? Volume2 : VolumeX

  return (
    <div className="flex items-center">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="min-h-11 gap-2 text-muted-foreground hover:text-foreground"
        aria-pressed={on}
        onClick={() => setSoundSettings({ on: !on })}
      >
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="text-xs font-medium">{t('sfx.soundLabel')}</span>
      </Button>
      <OnDemand load={load} variant="ghost" size="icon" className="size-11 text-muted-foreground hover:text-foreground" aria-label={t('sfx.settings')}>
        <SlidersHorizontal className="size-4" aria-hidden />
      </OnDemand>
    </div>
  )
}
