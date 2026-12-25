import { Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SuspectAvatar } from '@/components/SuspectAvatar'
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
import { isDiscordActivity } from '@/lib/discord-context'
import { resultImage, resultText, type ResultCard } from '@/lib/result-card'
import { canSharePicture, downloadPicture, sharePicture } from '@/lib/share-picture'
import { parseSuspect, suspectFor } from '@/lib/suspect-avatar'
import type { Player } from '@/types/game'

type ResultShareProps = {
  card: ResultCard
  imposters: Player[]
  /** The table is still playing, so the words are still news to somebody. */
  playing: boolean
}

const FILE = 'imposter-round.png'

/** The round as a picture, with a look at it (and a spoiler warning) before it goes anywhere. */
export function ResultShare({ card, imposters, playing }: ResultShareProps) {
  const { t } = useTranslation()
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" className="min-h-11 self-center">
          <Share2 aria-hidden />
          {t('result.open')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{t(playing ? 'result.spoiler' : 'result.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t(playing ? 'result.spoilerDesc' : 'result.desc')}</AlertDialogDescription>
        </AlertDialogHeader>
        <Picture card={card} imposters={imposters} />
        <AlertDialogCancel type="button" className="min-h-11">
          {t('result.close')}
        </AlertDialogCancel>
      </AlertDialogContent>
    </AlertDialog>
  )
}

/** Mounted with the dialog, so the picture is of the round as it was when it opened. */
function Picture({ card, imposters }: Omit<ResultShareProps, 'playing'>) {
  const { t } = useTranslation()
  const faces = useRef<HTMLDivElement>(null)
  const [first] = useState(card)
  /** Undefined while drawing, null when it cannot be drawn. */
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null | undefined>(undefined)
  const [note, setNote] = useState('')

  useEffect(() => {
    let gone = false
    let url = ''
    const drawings = [...(faces.current?.querySelectorAll('svg') ?? [])].map((svg) => new XMLSerializer().serializeToString(svg))
    void resultImage(first, drawings)
      .catch(() => null)
      .then((blob) => {
        if (gone) return
        if (blob) url = URL.createObjectURL(blob)
        setPicture(blob ? { blob, url } : null)
      })
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [first])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(resultText(first))
      setNote(t('result.copied'))
    } catch {
      window.prompt(t('daily.copyPrompt'), resultText(first))
    }
  }

  // Discord blocks downloads and share menus, so it only gets the copy.
  const files = picture && !isDiscordActivity() ? picture : null
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {/* Drawn faces only: a photo belongs to somebody. */}
      <div ref={faces} hidden>
        {imposters.slice(0, 3).map((p) => (
          <SuspectAvatar key={p.id} suspect={parseSuspect(p.avatar) ?? suspectFor(p.id)} size={460} />
        ))}
      </div>
      {picture ? (
        <img
          src={picture.url}
          alt={resultText(first)}
          width={1080}
          height={1350}
          className="mx-auto h-auto max-h-[45dvh] w-auto max-w-full rounded-lg"
        />
      ) : (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          {t(picture === null ? 'result.failed' : 'result.drawing')}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {files && canSharePicture(files.blob) ? (
          <Button
            type="button"
            className="min-h-11 sm:col-span-2"
            onClick={() => void sharePicture(files.blob, FILE).then((r) => setNote(r === 'saved' ? t('result.saved') : ''))}
          >
            {t('result.share')}
          </Button>
        ) : null}
        {files ? (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              downloadPicture(files.blob, FILE)
              setNote(t('result.saved'))
            }}
          >
            {t('result.save')}
          </Button>
        ) : null}
        <Button type="button" variant="outline" className="min-h-11" onClick={() => void copy()}>
          {t('result.copy')}
        </Button>
      </div>
      <p role="status" className="text-center text-sm text-foreground empty:hidden">
        {note}
      </p>
    </div>
  )
}
