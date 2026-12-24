import { useTranslation } from 'react-i18next'
import type { WheelId } from '../types/game'

/** Reminds everyone what the wheel changed this round. */
export function WheelRule({ id }: { id?: WheelId | null }) {
  const { t } = useTranslation()
  if (!id) return null
  return (
    <p className="rounded-xl border border-border bg-card px-4 py-2 text-center text-sm text-foreground">
      <span className="font-semibold">{t('wheel.now', { name: t(`wheel.${id}`) })}</span>{' '}
      {t(`wheel.${id}Desc`)}
    </p>
  )
}
