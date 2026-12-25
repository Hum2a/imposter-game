import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Coins, Dices, Mic, Tags, Target, Timer, type LucideIcon } from 'lucide-react'

import { ImposterIcon } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { WHEEL_IDS, type WheelId } from '../types/game'
import { isStill } from '@/lib/comfort'

const SLICE = 360 / WHEEL_IDS.length
const COLOURS = ['#0f6b45', '#b91c1c', '#9a6b00', '#1e3a5f', '#7c2d12', '#3f6212', '#831843']
const ICONS: Record<WheelId, LucideIcon | typeof ImposterIcon> = {
  twists: Dices,
  quick: Timer,
  oneShot: Target,
  category: Tags,
  lastWords: Mic,
  stakes: Coins,
  double: ImposterIcon,
}
const SPIN_MS = 2600

type RuleWheelProps = {
  result: { id: WheelId; respun: boolean }
  /** Host only. */
  onRespin?: () => void
}

/** Shows what the server already chose. With reduced motion the wheel simply stops there. */
export function RuleWheel({ result, onRespin }: RuleWheelProps) {
  const { t } = useTranslation()
  const [still] = useState(isStill)
  const [spinning, setSpinning] = useState(!still)
  const [done, setDone] = useState(still)
  const stop = 360 - (WHEEL_IDS.indexOf(result.id) + 0.5) * SLICE

  useEffect(() => {
    if (still) return
    const begin = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => setSpinning(false))
    )
    const end = window.setTimeout(() => setDone(true), SPIN_MS + 100)
    return () => {
      window.cancelAnimationFrame(begin)
      window.clearTimeout(end)
    }
  }, [still])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('wheel.title')}</CardTitle>
        <CardDescription>{t('wheel.desc')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4 sm:flex-row sm:gap-8">
        <div className="relative size-44 shrink-0" aria-hidden>
          <span className="absolute -top-2 left-1/2 z-raised -translate-x-1/2 text-xl leading-none text-foreground">
            ▼
          </span>
          <div
            className="size-full rounded-full border-4 border-border"
            style={{
              background: `conic-gradient(${COLOURS.map(
                (c, i) => `${c} ${i * SLICE}deg ${(i + 1) * SLICE}deg`
              ).join(', ')})`,
              transform: `rotate(${spinning ? 0 : (still ? 0 : 1440) + stop}deg)`,
              transition: still ? 'none' : `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.8, 0.2, 1)`,
            }}
          >
            {WHEEL_IDS.map((id, i) => {
              const Icon = ICONS[id]
              return (
              <span
                key={id}
                className="absolute inset-0 flex justify-center pt-3 text-felt-ink"
                style={{ transform: `rotate(${(i + 0.5) * SLICE}deg)` }}
              >
                <Icon className="size-6" aria-hidden />
              </span>
              )
            })}
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 text-center sm:items-start sm:text-left">
          <div role="status" className="space-y-1">
            {done ? (
              <>
                <p className="text-xl font-semibold text-foreground">{t(`wheel.${result.id}`)}</p>
                <p className="text-sm text-muted-foreground">{t(`wheel.${result.id}Desc`)}</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{t('wheel.spinning')}</p>
            )}
          </div>
          {onRespin && done && !result.respun ? (
            <Button type="button" variant="outline" className="min-h-11" onClick={onRespin}>
              {t('wheel.respin')}
            </Button>
          ) : null}
          {done && result.respun ? (
            <p className="text-xs text-muted-foreground">{t('wheel.respun')}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
