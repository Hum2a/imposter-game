import { Eye, EyeOff } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

type PeekCardProps = {
  /** Only in the page while someone is peeking. */
  children: ReactNode
  /** Styles the face, never the back: a neighbour must not learn the role. */
  faceClassName?: string
}

/** A face-down card. Hold it to look, or press Enter to turn it over and back. */
export function PeekCard({ children, faceClassName }: PeekCardProps) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const still = useReducedMotion()
  const Icon = shown ? EyeOff : Eye

  useEffect(() => {
    if (!shown) return
    const hide = () => setShown(false)
    const onVisibility = () => document.visibilityState === 'hidden' && hide()
    window.addEventListener('blur', hide)
    // Released anywhere, even off the button.
    window.addEventListener('pointerup', hide)
    window.addEventListener('pointercancel', hide)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', hide)
      window.removeEventListener('pointerup', hide)
      window.removeEventListener('pointercancel', hide)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [shown])

  return (
    <div className="flex flex-col gap-3">
      <div aria-live="polite" className="[perspective:1000px]">
        <motion.div
          key={shown ? 'face' : 'back'}
          initial={still ? false : { rotateY: shown ? -90 : 90 }}
          animate={{ rotateY: 0 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className={cn(
            'flex min-h-84 flex-col items-center justify-center gap-3 rounded-xl border-2 px-5 py-6 text-center shadow-[0_4px_0_var(--card-edge)]',
            shown ? cn('bg-card', faceClassName) : 'border-border bg-[repeating-linear-gradient(45deg,oklch(0.42_0.1_158)_0_14px,oklch(0.38_0.1_158)_14px_28px)]'
          )}
        >
          {shown ? (
            children
          ) : (
            <p className="rounded-full bg-[oklch(0.3_0.07_158)] px-5 py-2 font-display text-2xl text-[oklch(0.96_0.03_100)]">
              {t('peek.back')}
            </p>
          )}
        </motion.div>
      </div>
      <button
        type="button"
        aria-pressed={shown}
        aria-describedby="peek-help"
        className="flex min-h-14 w-full touch-manipulation select-none items-center justify-center gap-2 rounded-lg bg-primary px-4 text-lg font-semibold text-primary-foreground outline-none [-webkit-touch-callout:none] focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onPointerDown={(e) => {
          if (e.button === 0) setShown(true)
        }}
        onContextMenu={(e) => e.preventDefault()}
        onBlur={() => setShown(false)}
        // Keyboards and screen readers click without a pointer.
        onClick={(e) => {
          if (e.detail === 0) setShown((s) => !s)
        }}
      >
        <Icon className="size-5" aria-hidden />
        {t('peek.hold')}
      </button>
      <p id="peek-help" className="text-center text-sm text-muted-foreground">
        {t('peek.help')}
      </p>
    </div>
  )
}
