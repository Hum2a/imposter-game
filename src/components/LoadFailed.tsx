import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

/** Something could not be fetched. Says so, and offers another go. */
export function LoadFailed({ children, onRetry }: { children: string; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="flex flex-col items-start gap-3 text-base text-foreground">
      <p>{children}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
        {t('states.retry')}
      </Button>
    </div>
  )
}
