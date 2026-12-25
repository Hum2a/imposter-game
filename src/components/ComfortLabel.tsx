import { ALargeSmall } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** What the Comfort button says, before and after its panel has been fetched. */
export function ComfortLabel() {
  const { t } = useTranslation()
  return (
    <>
      <ALargeSmall className="size-5" aria-hidden />
      <span className="text-xs font-medium">{t('comfort.open')}</span>
    </>
  )
}
