import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TUTORIAL_IMPOSTER, TUTORIAL_SEATS, checkTutorialClue, tutorialVotes } from '@/lib/tutorial'

const STEPS = ['word', 'clue', 'suspect', 'vote', 'reveal'] as const

type TutorialRoundProps = {
  onExit: () => void
  exitLabel: string
}

/** A scripted practice round against three pretend players. Nothing is sent or saved. */
export function TutorialRound({ onExit, exitLabel }: TutorialRoundProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState(0)
  const [clue, setClue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [suspect, setSuspect] = useState<number | null>(null)
  const [vote, setVote] = useState<number | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const name = STEPS[step]!
  const word = t('tutorial.word')

  // Screen readers and keyboards follow along to each new step.
  useEffect(() => {
    title.current?.focus()
  }, [step])

  const next = () => setStep(step + 1)
  const restart = () => {
    setStep(0)
    setClue('')
    setError(null)
    setSuspect(null)
    setVote(null)
  }
  const seat = (i: number) => TUTORIAL_SEATS[i]!

  const clueList = (picked: number | null, onPick: (i: number) => void) => (
    <ul aria-label={t('tutorial.clues')} className="space-y-2">
      <li className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-2">
        <span className="font-medium">{t('tutorial.you')}</span>
        <span className="break-all">{clue}</span>
      </li>
      {TUTORIAL_SEATS.map((s, i) => (
        <li key={s.name}>
          <Button
            type="button"
            variant={picked === i ? 'default' : 'outline'}
            aria-pressed={picked === i}
            className="min-h-11 w-full justify-between px-4"
            onClick={() => onPick(i)}
          >
            <span className="font-medium">{s.name}</span>
            <span className="sr-only">: </span>
            <span>{t(s.clue)}</span>
          </Button>
        </li>
      ))}
    </ul>
  )

  const votes = vote === null ? [] : tutorialVotes(vote)

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant="secondary">{t('tutorial.step', { step: step + 1, total: STEPS.length })}</Badge>
          <Button type="button" variant="ghost" className="min-h-11" onClick={onExit}>
            {name === 'reveal' ? exitLabel : t('tutorial.skip')}
          </Button>
        </div>
        <CardTitle className="text-2xl">
          <h1 ref={title} tabIndex={-1} className="outline-none">
            {t(`tutorial.${name}Title`)}
          </h1>
        </CardTitle>
        <CardDescription className="text-base">{t(`tutorial.${name}Body`, { word })}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {name === 'word' ? (
          <>
            <p className="rounded-lg border border-border bg-muted/40 p-6 text-center text-3xl font-semibold">
              {word}
            </p>
            <Button type="button" className="min-h-11" onClick={next}>
              {t('tutorial.gotIt')}
            </Button>
          </>
        ) : null}

        {name === 'clue' ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault()
              const problem = checkTutorialClue(clue, word)
              setError(problem)
              if (!problem) {
                setClue(clue.trim())
                next()
              }
            }}
          >
            <Label htmlFor="tutorial-clue">{t('tutorial.clueLabel')}</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="tutorial-clue"
                className="min-h-11 w-auto min-w-40 flex-1"
                value={clue}
                maxLength={40}
                autoComplete="off"
                placeholder={t('tutorial.cluePlaceholder')}
                aria-describedby="tutorial-clue-error"
                aria-invalid={error !== null}
                onChange={(e) => {
                  setClue(e.target.value)
                  setError(null)
                }}
              />
              <Button type="submit" className="min-h-11">
                {t('tutorial.submit')}
              </Button>
            </div>
            <p id="tutorial-clue-error" role="status" className="text-sm text-destructive">
              {error ? t(`tutorial.${error}`) : ''}
            </p>
          </form>
        ) : null}

        {name === 'suspect' ? (
          <>
            {clueList(suspect, setSuspect)}
            <p role="status" className="text-sm text-foreground">
              {suspect === null
                ? ''
                : t(suspect === TUTORIAL_IMPOSTER ? 'tutorial.suspectRight' : 'tutorial.suspectWrong', {
                    name: seat(suspect).name,
                    other: seat(TUTORIAL_IMPOSTER).name,
                    clue: t(seat(TUTORIAL_IMPOSTER).clue),
                  })}
            </p>
            <Button type="button" className="min-h-11" disabled={suspect === null} onClick={next}>
              {t('tutorial.toVote')}
            </Button>
          </>
        ) : null}

        {name === 'vote' ? (
          <>
            {clueList(vote, setVote)}
            <Button type="button" className="min-h-11" disabled={vote === null} onClick={next}>
              {t('tutorial.confirmVote')}
            </Button>
          </>
        ) : null}

        {name === 'reveal' ? (
          <>
            <p className="text-lg font-semibold">
              {t('tutorial.caught', { name: seat(TUTORIAL_IMPOSTER).name })}
            </p>
            <p>{t('tutorial.words', { word, other: t('tutorial.otherWord') })}</p>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {votes.map((v) => (
                <li key={v.name ?? 'you'}>
                  {t('tutorial.votes', { name: v.name ?? t('tutorial.you'), count: v.count })}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted-foreground">{t('tutorial.nextTime')}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" className="min-h-11" onClick={onExit}>
                {exitLabel}
              </Button>
              <Button type="button" variant="outline" className="min-h-11" onClick={restart}>
                {t('tutorial.again')}
              </Button>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
