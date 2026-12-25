import { Flag } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { REPORT_REASONS, reportPublicTable, type ReportReason } from '@/lib/public-tables'

/** Report a public table, with a reason. */
export function ReportTable({ code, name }: { code: string; name: string }) {
  const { t } = useTranslation()
  return (
    <ReportButton
      name={name}
      title={t('tables.reportTitle')}
      body={t('tables.reportBody')}
      send={(reason) => reportPublicTable(code, reason)}
    />
  )
}

type ReportButtonProps = {
  name: string
  title: string
  body: string
  /** False when it did not arrive. */
  send: (reason: ReportReason) => Promise<boolean>
}

export function ReportButton({ name, title, body, send }: ReportButtonProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<'reported' | 'reportFailed' | null>(null)

  const report = async (reason: ReportReason) => {
    setBusy(true)
    const ok = await send(reason)
    setBusy(false)
    setResult(ok ? 'reported' : 'reportFailed')
    if (ok) setOpen(false)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {result === 'reported' ? null : (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" className="min-h-11" aria-label={t('tables.reportAria', { name })}>
              <Flag aria-hidden />
              {t('tables.report')}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{title}</AlertDialogTitle>
              <AlertDialogDescription>{body}</AlertDialogDescription>
            </AlertDialogHeader>
            <div className="grid gap-2">
              {REPORT_REASONS.map((reason) => (
                <Button key={reason} type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void report(reason)}>
                  {t(`tables.reason_${reason}`)}
                </Button>
              ))}
              {result ? (
                <p role="alert" className="text-center text-sm text-foreground">
                  {t(`tables.${result}`)}
                </p>
              ) : null}
            </div>
            <AlertDialogCancel type="button" className="min-h-11">
              {t('common.cancel')}
            </AlertDialogCancel>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <span role="status" className="text-sm text-foreground">
        {result === 'reported' ? t('tables.reported') : ''}
      </span>
    </div>
  )
}
