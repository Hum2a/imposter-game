import { lazy, memo, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { WORD_LEVELS } from '@/data/presets'
import { packInSeason, WORD_PACK_OPTIONS } from '@/data/word-pack-options'
import { sendRules } from '@/lib/host-rules'
import { pairIssue, parseAllPastedPairs, parseFirstPastedPair } from '@/lib/paste-word-pairs'
import { isSupabaseConfigured } from '@/lib/supabase-client'
import { cn } from '@/lib/utils'
import type { WordDraft } from '@/lib/word-draft'
import { wordPackHint, wordPackLabel } from '@/lib/word-pack-i18n'
import type { ClientMessage, GameSettings } from '@/types/game'
import { LobbySection } from './LobbySection'
import { PairCheck } from './PairCheck'

// Only the website has these, so Discord players never download them.
const SavedWordListsPanel = lazy(() => import('@/components/SavedWordListsPanel').then((m) => ({ default: m.SavedWordListsPanel })))
const SharedPacksPanel = lazy(() => import('@/components/SharedPacksPanel').then((m) => ({ default: m.SharedPacksPanel })))

type LobbyWordsProps = {
  draft: WordDraft
  setDraft: (change: (before: WordDraft) => WordDraft) => void
  wordPackId: string
  settings: GameSettings
  hasCustomNextRound?: boolean
  pairsLeft?: number | null
  savedWordListsEnabled: boolean
  send: (msg: ClientMessage) => void
  onDismissPartyError?: () => void
}

/** Where the host picks the words. Drawn again only when something in it changed, not on every press at the table. */
export const LobbyWords = memo(function LobbyWords({ draft, setDraft, wordPackId, settings, hasCustomNextRound, pairsLeft, savedWordListsEnabled, send, onDismissPartyError }: LobbyWordsProps) {
  const { t } = useTranslation()
  const [pasteHint, setPasteHint] = useState<string | null>(null)
  const [savedListsVersion, setSavedListsVersion] = useState(0)
  // A shared pack link opens the section it lands in.
  const [openWords] = useState(() => new URLSearchParams(window.location.search).has('pack'))
  const { crew: crewWord, imposter: imposterWord, category, paste: pasteText } = draft
  const change = (patch: Partial<WordDraft>) => setDraft((before) => ({ ...before, ...patch }))
  const setPasteText = (paste: string) => change({ paste })
  const seasonPack = packInSeason()
  const changeRules = (patch: Partial<GameSettings>) => sendRules(settings, patch, send, onDismissPartyError)

  return (
    <LobbySection
      title={t('lobby.wordPackSection')}
      hint={
        hasCustomNextRound
          ? t('lobby.wordsOwn')
          : wordPackLabel(wordPackId, t)
      }
      defaultOpen={openWords}
    >
      <p className="text-sm text-muted-foreground">{t('lobby.wordPackHelp')}</p>
      {seasonPack && seasonPack.id !== wordPackId ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2">
          <p className="text-sm text-foreground">
            {t('lobby.seasonTitle', { pack: wordPackLabel(seasonPack.id, t) })}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              onDismissPartyError?.()
              send({ type: 'SET_WORD_PACK', packId: seasonPack.id })
            }}
          >
            {t('lobby.seasonUse')}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor="word-pack">{t('lobby.packForRandom')}</Label>
          <select
            id="word-pack"
            className={cn(
              'h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base text-foreground shadow-xs transition-[color,box-shadow] outline-none md:text-sm dark:bg-input/30',
              'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'
            )}
            value={
              WORD_PACK_OPTIONS.some((o) => o.id === wordPackId)
                ? wordPackId
                : WORD_PACK_OPTIONS[0]!.id
            }
            onChange={(e) => {
              onDismissPartyError?.()
              send({ type: 'SET_WORD_PACK', packId: e.target.value })
            }}
            aria-label={t('lobby.packSelectAria')}
          >
            {WORD_PACK_OPTIONS.map((o) => {
              const label = wordPackLabel(o.id, t)
              const hint = wordPackHint(o.id, t)
              return (
                <option key={o.id} value={o.id}>
                  {hint ? `${label} (${hint})` : label}
                </option>
              )
            })}
          </select>
        </div>
        <Button
          type="button"
          variant="secondary"
          className="min-h-11 w-full shrink-0 sm:w-auto"
          onClick={() => {
            onDismissPartyError?.()
            send({ type: 'ROLL_PACK_PAIR' })
          }}
        >
          {t('lobby.randomFromPack')}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div className="space-y-1.5">
          <Label htmlFor="word-level">{t('lobby.wordLevel')}</Label>
          <select
            id="word-level"
            className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground sm:w-auto"
            value={settings.wordLevel}
            onChange={(e) =>
              changeRules({ wordLevel: e.target.value as GameSettings['wordLevel'] })
            }
          >
            {WORD_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t(`lobby.wordLevel_${level}`)}
              </option>
            ))}
          </select>
        </div>
        {typeof pairsLeft === 'number' ? (
          <p className="pb-3 text-sm text-muted-foreground">
            {pairsLeft === 0
              ? t('lobby.pairsNone')
              : t('lobby.pairsLeft', { count: pairsLeft })}
          </p>
        ) : null}
      </div>
      {WORD_PACK_OPTIONS.find((o) => o.id === wordPackId)?.family ? (
        <p className="text-xs text-muted-foreground">{t('lobby.familyFilter')}</p>
      ) : null}

      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground pt-1">
        {t('lobby.pasteSection')}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="paste-pairs">{t('lobby.pasteLabel')}</Label>
        <textarea
          id="paste-pairs"
          rows={3}
          placeholder={t('lobby.pastePlaceholder')}
          className={cn(
            'w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none md:text-sm dark:bg-input/30',
            'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
            'placeholder:text-muted-foreground disabled:opacity-50'
          )}
          value={pasteText}
          onChange={(e) => {
            change({ paste: e.target.value })
            if (pasteHint) setPasteHint(null)
          }}
          aria-label={t('lobby.pasteAria')}
        />
        <PairCheck text={pasteText} />
        {pasteHint ? <p className="text-sm text-warn">{pasteHint}</p> : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => {
            const p = parseFirstPastedPair(pasteText)
            if (p) {
              change({ crew: p.crew, imposter: p.imposter })
              setPasteHint(null)
              onDismissPartyError?.()
            } else {
              setPasteHint(t('lobby.pasteHint'))
            }
          }}
        >
          {t('lobby.loadFirstPair')}
        </Button>{' '}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => {
            const pairs = parseAllPastedPairs(pasteText)
            const p = pairs[Math.floor(Math.random() * pairs.length)]
            if (p) {
              change({ crew: p.crew, imposter: p.imposter })
              onDismissPartyError?.()
            }
            setPasteHint(p ? null : t('lobby.pasteHint'))
          }}
        >
          {t('lobby.loadRandomPair')}
        </Button>
      </div>

      <Suspense>
      {savedWordListsEnabled ? (
        <SavedWordListsPanel
          key={savedListsVersion}
          pasteText={pasteText}
          onPasteTextChange={setPasteText}
          onLoadPairIntoFields={(crew, imposter) => {
            change({ crew, imposter })
            onDismissPartyError?.()
          }}
          onClearPasteHint={() => setPasteHint(null)}
        />
      ) : null}
      {isSupabaseConfigured() ? (
        <SharedPacksPanel
          pasteText={pasteText}
          onPasteTextChange={setPasteText}
          onSaved={
            savedWordListsEnabled ? () => setSavedListsVersion((v) => v + 1) : undefined
          }
        />
      ) : null}
      </Suspense>

      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground pt-2">
        {t('lobby.crewImposterSection')}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="crew-word">{t('lobby.crewWord')}</Label>
          <Input
            id="crew-word"
            value={crewWord}
            onChange={(e) => change({ crew: e.target.value })}
            maxLength={40}
            placeholder={t('lobby.crewPlaceholder')}
            autoComplete="off"
            aria-label={t('lobby.crewWordAria')}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="imposter-word">{t('lobby.imposterWord')}</Label>
          <Input
            id="imposter-word"
            value={imposterWord}
            onChange={(e) => change({ imposter: e.target.value })}
            maxLength={40}
            placeholder={t('lobby.imposterPlaceholder')}
            autoComplete="off"
            aria-label={t('lobby.imposterWordAria')}
          />
        </div>
        {settings.categoryOnly ? (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="word-category">{t('lobby.category')}</Label>
            <Input
              id="word-category"
              value={category}
              onChange={(e) => change({ category: e.target.value })}
              maxLength={40}
              placeholder={t('lobby.categoryPlaceholder')}
              autoComplete="off"
            />
          </div>
        ) : null}
      </div>
      {crewWord.trim() && imposterWord.trim() && pairIssue(crewWord, imposterWord) ? (
        <p role="status" className="text-sm text-warn">
          {crewWord.trim()} / {imposterWord.trim()}:{' '}
          {t(`pairCheck.${pairIssue(crewWord, imposterWord)}`)}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="secondary"
          className="min-h-11 w-full sm:w-auto"
          onClick={() => {
            onDismissPartyError?.()
            send({ type: 'SET_NEXT_WORDS', word: crewWord, imposterWord, category })
          }}
        >
          {t('lobby.useThese')}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full sm:w-auto"
          disabled={!hasCustomNextRound}
          onClick={() => {
            onDismissPartyError?.()
            send({ type: 'CLEAR_NEXT_WORDS' })
            change({ crew: '', imposter: '', category: '' })
          }}
        >
          {t('lobby.useRandom')}
        </Button>
      </div>
    </LobbySection>
  )
})
