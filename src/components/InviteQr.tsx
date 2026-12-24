import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Draws a link as a QR code. Always black on white, so phones can read it in either theme. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [code, setCode] = useState<{ size: number; path: string } | null>(null)

  useEffect(() => {
    let gone = false
    void import('uqr').then(({ encode }) => {
      if (gone) return
      const { data, size } = encode(text, { ecc: 'M', border: 4 })
      const path = data
        .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
        .join('')
      setCode({ size, path })
    })
    return () => {
      gone = true
    }
  }, [text])

  return (
    <div className="aspect-square w-full max-w-sm overflow-hidden rounded-lg border border-border bg-white">
      {code ? (
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${code.size} ${code.size}`}
          shapeRendering="crispEdges"
          className="size-full"
        >
          <path d={code.path} fill="#000" />
        </svg>
      ) : null}
    </div>
  )
}

/** Opens in place, below its button, so it never covers the players. */
export function InviteQr({
  url,
  code,
  className,
  onOpenChange,
}: {
  url: string
  code: string
  className?: string
  onOpenChange?: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className={cn('space-y-2', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          onOpenChange?.(!open)
        }}
      >
        {open ? t('invite.hideQr') : t('invite.showQr')}
      </Button>
      {open ? (
        <>
          <QrCode text={url} label={t('invite.qrLabel', { code })} />
          <p className="text-sm text-muted-foreground">{t('invite.qrHelp')}</p>
        </>
      ) : null}
    </div>
  )
}
