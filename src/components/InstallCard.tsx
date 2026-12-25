import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { askInstall, closeInstall, useInstallWay } from '@/lib/install'

/** After a finished round: keep the game on the home screen. Never shown again once answered. */
export function InstallCard() {
  const { t } = useTranslation()
  const way = useInstallWay()
  if (!way) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('install.title')}</CardTitle>
        <CardDescription>{t(way === 'ask' ? 'install.why' : 'install.byHand')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {way === 'ask' ? (
          <Button type="button" className="min-h-11" onClick={() => void askInstall()}>
            {t('install.add')}
          </Button>
        ) : null}
        <Button type="button" variant="outline" className="min-h-11" onClick={closeInstall}>
          {t(way === 'ask' ? 'install.no' : 'install.gotIt')}
        </Button>
      </CardContent>
    </Card>
  )
}
