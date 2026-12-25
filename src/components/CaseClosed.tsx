import { FastForward } from 'lucide-react'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Avatar } from '@/components/Avatar'
import { Confetti, Shatter } from '@/components/fun/VerdictEffects'
import { Badge } from '@/components/ui/badge'
import { BorderBeam } from '@/components/ui/border-beam'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { awardNames, type Award, type Outcome } from '@/lib/round-awards'
import { cn } from '@/lib/utils'
import type { Player } from '@/types/game'
import { usePlain } from '@/lib/comfort'
import { SECONDS, SPRING, STAGGER } from '@/lib/motion'

type CaseClosedProps = {
  /** 1 unmasks, 2 shows the words, 3 gives the verdict. */
  step: number
  still: boolean
  onSkip: () => void
  verdict: string
  outcome: Outcome
  imposters: Player[]
  words: { label: string; word: string; imposter: boolean }[]
  awards: Award[]
  /** Fine print under the verdict. */
  children?: ReactNode
}

export const CASE_STEPS = 3

/** The end of a round in one frame, built up a beat at a time. Everything keeps its place throughout. */
export function CaseClosed({ step, still, onSkip, verdict, outcome, imposters, words, awards, children }: CaseClosedProps) {
  const { t } = useTranslation()
  const [unmasked, worded, closed] = [step >= 1, step >= 2, step >= 3]
  const plain = usePlain()
  const pop = still ? false : { opacity: 0, scale: 0.85 }

  return (
    <Card className={cn('relative overflow-hidden border-2', closed && { won: 'border-primary', lost: 'border-stamp', neutral: '' }[outcome])}>
      {closed && !plain && outcome === 'lost' ? <Shatter /> : null}
      <CardHeader className="relative text-center">
        <div className="flex justify-center">
          <Badge variant="outline">{t('reveal.roundOver')}</Badge>
        </div>
        <CardTitle className="text-3xl sm:text-4xl">
          {closed && outcome !== 'neutral' ? t(outcome === 'won' ? 'reveal.youWon' : 'reveal.youLost') : t('reveal.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="relative flex flex-col gap-6">
        <div className="grid items-center gap-6 md:grid-cols-2">
          {imposters.length > 0 ? (
            <section aria-label={t(imposters.length > 1 ? 'reveal.imposterCardTitleMany' : 'reveal.imposterCardTitle')}>
              <ul className="flex flex-wrap justify-center gap-4">
                {imposters.map((p) => (
                  <li key={p.id} className="[perspective:900px]">
                    <motion.div
                      key={unmasked ? 'face' : 'back'}
                      initial={still || !unmasked ? false : { rotateY: -90 }}
                      animate={{ rotateY: 0 }}
                      transition={SPRING.flip}
                      className={cn('poster w-40', !unmasked && 'poster-back')}
                    >
                      <span className={cn('flex w-full flex-col items-center gap-2', !unmasked && 'invisible')}>
                        <Avatar user={{ id: p.id, name: p.name, avatar: p.avatar }} size={96} />
                        <span className="max-w-full truncate text-xl font-semibold">{p.name}</span>
                        <span className="stamp text-sm">{t('reveal.imposterStamp')}</span>
                      </span>
                      {unmasked ? null : (
                        <span className="absolute inset-0 flex items-center justify-center font-display text-7xl text-felt-ink">
                          ?
                        </span>
                      )}
                    </motion.div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <dl className={cn('flex flex-col gap-3', !worded && 'invisible', imposters.length === 0 && 'md:col-span-2')}>
            {words.map(({ label, word, imposter }) => (
              <motion.div
                key={worded ? label : `${label}-hidden`}
                initial={still ? false : { opacity: 0, x: imposter ? 40 : -40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: SECONDS.card, ease: 'easeOut' }}
                className={cn('rounded-lg border-l-4 bg-muted px-4 py-3', imposter ? 'border-stamp' : 'border-primary')}
              >
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-display text-2xl text-foreground [overflow-wrap:anywhere]">{word}</dd>
              </motion.div>
            ))}
          </dl>
        </div>

        <div className={cn('flex flex-col items-center gap-3 text-center', !closed && 'invisible')}>
          <p role="status" className="max-w-full">
            {closed ? (
              <span className={cn('stamp bg-card text-2xl sm:text-3xl', !still && 'animate-stamp')}>{verdict}</span>
            ) : (
              <span aria-hidden className="stamp text-2xl sm:text-3xl">{verdict}</span>
            )}
          </p>
          {children}
          {awards.length > 0 ? (
            <ul aria-label={t('reveal.awards')} className="flex flex-wrap justify-center gap-3 pt-1">
              {awards.map((a, i) => (
                <motion.li
                  key={closed ? a.id : `${a.id}-hidden`}
                  initial={pop}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ ...SPRING.pop, delay: SECONDS.beat + i * STAGGER }}
                  className="flex max-w-full flex-col rounded-lg bg-muted px-4 py-2"
                >
                  <span className="font-semibold text-foreground">{t(`reveal.award_${a.id}`)}</span>
                  <span className="text-sm text-muted-foreground">{awardNames(a)}</span>
                  {a.clue ? <span className="font-mono text-sm text-foreground [overflow-wrap:anywhere]">“{a.clue}”</span> : null}
                </motion.li>
              ))}
            </ul>
          ) : null}
        </div>

        {closed ? null : (
          <Button type="button" variant="outline" className="absolute bottom-0 left-1/2 min-h-11 -translate-x-1/2" onClick={onSkip}>
            <FastForward aria-hidden />
            {t('reveal.skip')}
          </Button>
        )}
      </CardContent>
      {closed && !plain && outcome === 'won' ? (
        <>
          <Confetti />
          <BorderBeam size={120} duration={6} />
        </>
      ) : null}
    </Card>
  )
}
