import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, X } from 'lucide-react'

import { ImposterIcon } from '@/components/icons'

import { GameAtmosphere } from '@/components/fun/GameAtmosphere'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  dailyDate,
  dailyNumber,
  dailyScore,
  dailyShareText,
  dailyStreak,
  dailyTables,
  nextDailyAt,
} from '@/lib/daily'
import { loadDaily, saveDaily, syncDaily } from '@/lib/daily-store'

/** One seeded puzzle a day: find the imposter at three tables. */
export function DailyPage() {
  const { t } = useTranslation()
  const [save, setSave] = useState(() => loadDaily())
  const [now, setNow] = useState(() => Date.now())
  const [shown, setShown] = useState(() => save.picks.length)
  const [copied, setCopied] = useState(false)

  const tables = dailyTables(save.date)
  const finished = save.picks.length >= tables.length
  const table = tables[shown]
  const picked = save.picks[shown]
  const newDay = dailyDate(now) !== save.date

  useEffect(() => {
    document.title = `${t('daily.title')} · Imposter`
  }, [t])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  // Bring in days played on other devices, and store a finished day.
  const score = dailyScore(tables, save.picks)
  useEffect(() => {
    let live = true
    void syncDaily(finished ? { date: save.date, score } : undefined).then((days) => {
      if (live && days) setSave((s) => ({ ...s, days: [...new Set([...s.days, ...days])] }))
    })
    return () => {
      live = false
    }
  }, [finished, save.date, score])

  const choose = (seat: number) => {
    if (!table || picked !== undefined) return
    const picks = [...save.picks, seat]
    const days = picks.length === tables.length ? [...save.days, save.date] : save.days
    const next = { ...save, picks, days }
    saveDaily(next)
    setSave(next)
  }

  const share = async () => {
    const text = dailyShareText(save.date, tables, save.picks, `${window.location.origin}/daily`)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      window.prompt(t('daily.copyPrompt'), text)
    }
  }

  const minutes = Math.max(0, Math.ceil((nextDailyAt(now) - now) / 60_000))
  const streak = dailyStreak(save.days, save.date)

  return (
    <GameAtmosphere>
      <main className="relative z-raised mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 py-10">
        <p className="text-sm">
          <a className="text-primary underline-offset-4 hover:underline" href="/">
            {t('site.brand')}
          </a>
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">{t('daily.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('daily.lead')}</p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">#{dailyNumber(save.date)}</Badge>
          <Badge variant="outline">{t('daily.streak', { count: streak })}</Badge>
        </div>

        {newDay ? (
          <Button type="button" className="min-h-11" onClick={() => window.location.reload()}>
            {t('daily.newPuzzle')}
          </Button>
        ) : null}

        {table ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">
                {t('daily.table', { current: shown + 1, total: tables.length })}
              </CardTitle>
              <CardDescription>{t('daily.tableHelp')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <ul className="flex flex-col gap-2">
                {table.seats.map((seat, i) => {
                  const isImposter = i === table.imposter
                  const mark =
                    picked === undefined
                      ? ''
                      : isImposter
                        ? 'border-good bg-good/10'
                        : i === picked
                          ? 'border-stamp bg-stamp/10'
                          : ''
                  return (
                    <li key={seat.name}>
                      <Button
                        type="button"
                        variant="outline"
                        aria-disabled={picked !== undefined}
                        className={`h-auto min-h-12 w-full justify-between gap-3 px-4 text-base ${mark}`}
                        onClick={() => choose(i)}
                      >
                        <span className="flex min-w-0 flex-wrap items-center gap-2 font-normal">
                          {seat.name}
                          {picked !== undefined && isImposter ? (
                            <Badge variant="outline" className="gap-1 bg-card">
                              <ImposterIcon />
                              {t('reveal.imposterStamp')}
                            </Badge>
                          ) : null}
                          {i === picked ? (
                            <Badge variant="outline" className="gap-1 bg-card">
                              {isImposter ? <Check aria-hidden /> : <X aria-hidden />}
                              {t('daily.yourPick')}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="font-semibold">{seat.clue}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
              <p role="status" className="text-sm font-medium text-foreground">
                {picked === undefined
                  ? ''
                  : t(picked === table.imposter ? 'daily.right' : 'daily.wrong', {
                      name: table.seats[table.imposter]!.name,
                      word: table.word,
                      other: table.imposterWord,
                    })}
              </p>
              {picked !== undefined ? (
                <Button type="button" className="min-h-11" onClick={() => setShown(shown + 1)}>
                  {t(finished ? 'daily.seeResult' : 'daily.nextTable')}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">
                {t('daily.result', { score, total: tables.length })}
              </CardTitle>
              <CardDescription>
                {t('daily.nextIn', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p aria-hidden className="text-3xl">
                {tables.map((x, i) => (x.imposter === save.picks[i] ? '✅' : '❌')).join('')}
              </p>
              <ul className="space-y-1 text-sm text-muted-foreground">
                {tables.map((x) => (
                  <li key={x.word}>
                    {t('daily.answer', {
                      name: x.seats[x.imposter]!.name,
                      word: x.word,
                      other: x.imposterWord,
                    })}
                  </li>
                ))}
              </ul>
              <Button type="button" className="min-h-11" onClick={() => void share()}>
                {t(copied ? 'daily.copied' : 'daily.share')}
              </Button>
              <a className="text-sm text-primary underline-offset-4 hover:underline" href="/play">
                {t('daily.playFriends')}
              </a>
            </CardContent>
          </Card>
        )}
        <p className="text-xs text-muted-foreground">{t('daily.resets')}</p>
      </main>
    </GameAtmosphere>
  )
}
