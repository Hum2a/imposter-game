import { MessageCircleQuestion } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { talkPrompt, TALK_MS } from '@/lib/table-talk'

/**
 * Something to argue about while seats fill. Prompts follow the clock, so the whole table reads
 * the same one. Asking for another stops them turning over by themselves.
 */
export function TableTalk() {
  const { t } = useTranslation()
  const still = useReducedMotion() === true
  const [turn, setTurn] = useState(() => Math.floor(Date.now() / TALK_MS))
  const [mine, setMine] = useState(false)

  useEffect(() => {
    if (still || mine) return
    const timer = setInterval(() => setTurn(Math.floor(Date.now() / TALK_MS)), 1000)
    return () => clearInterval(timer)
  }, [still, mine])

  return (
    <section aria-label={t('talk.title')} className="flex flex-col items-center gap-3 rounded-lg bg-muted px-4 py-4 text-center sm:flex-row sm:text-left">
      <MessageCircleQuestion aria-hidden className="size-6 shrink-0 text-primary" />
      <p key={turn} className="min-h-12 flex-1 content-center text-lg font-medium text-foreground motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300">
        {t(`talk.${talkPrompt(turn)}`)}
      </p>
      <Button
        type="button"
        variant="outline"
        className="min-h-11 shrink-0"
        onClick={() => {
          setMine(true)
          setTurn((n) => n + 1)
        }}
      >
        {t('talk.another')}
      </Button>
    </section>
  )
}
