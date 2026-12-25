import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, ServerCrash } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
export function AppErrorState({ message, hint }: { message: string; hint: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md shadow-md">
        <CardContent className="pt-6">
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertTitle>{message}</AlertTitle>
            <AlertDescription>{hint}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    </div>
  )
}

/** An empty table while the players are on their way. It looks the same as the one drawn before any script has run. */
export function AppLoadingState({
  label,
  description,
}: {
  label: string
  description?: ReactNode
}) {
  return (
    <div className="grid min-h-svh grid-rows-[1fr_auto_1fr] justify-items-center bg-background px-6 text-center text-muted-foreground">
      <div className="empty-table row-start-2" aria-hidden />
      {/* Full width, so a longer line arriving later doesn't move the first one. */}
      <div className="row-start-3 flex w-full flex-col items-center gap-3 py-6">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {description ? (
          <p className="max-w-sm text-pretty text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
    </div>
  )
}

export function AppConfigWarning({
  title,
  body,
  codeHint,
}: {
  title: string
  body: ReactNode
  codeHint?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md shadow-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <ServerCrash className="size-5 text-warn" aria-hidden />
            {title}
          </CardTitle>
          <CardDescription className="text-pretty text-base">{body}</CardDescription>
        </CardHeader>
        {codeHint ? (
          <CardContent className="pt-0">
            <Alert>
              <AlertTitle>{t('states.quickFix')}</AlertTitle>
              <AlertDescription className="text-left">{codeHint}</AlertDescription>
            </Alert>
          </CardContent>
        ) : null}
      </Card>
    </div>
  )
}
