import { expect, test, type Page } from '@playwright/test'
import en from '../src/i18n/locales/en.json' with { type: 'json' }
import es from '../src/i18n/locales/es.json' with { type: 'json' }
import pt from '../src/i18n/locales/pt.json' with { type: 'json' }
import { expectFits } from './fits'
import { useFreshMockRoom } from './mock-room'

type Tree = { [key: string]: string | Tree }
const flat = (tree: Tree): string[] => Object.values(tree).flatMap((v) => (typeof v === 'string' ? [v] : flat(v)))

/** English lines that mean the page forgot to translate: long enough not to be a name. */
async function expectNoEnglish(page: Page, words: Tree, where: string) {
  const own = new Set(flat(words))
  const english = flat(en).filter((s) => s.length > 14 && !s.includes('{{') && !own.has(s))
  const seen = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('[aria-label], [placeholder]')].flatMap((el) => [
      el.getAttribute('aria-label') ?? '',
      el.getAttribute('placeholder') ?? '',
    ])
    return [document.body.innerText, ...labels].join('\n')
  })
  expect.soft(english.filter((s) => seen.includes(s)), where).toEqual([])
}

for (const [language, words] of [['es', es], ['pt', pt]] as const) {
  test(`a whole round in ${language}, with no English left over`, async ({ page }) => {
    test.setTimeout(150_000)
    await page.setViewportSize({ width: 375, height: 812 })
    await useFreshMockRoom(page, `e2e-i18n-${language}`)
    await page.addInitScript((l) => window.localStorage.setItem('i18nextLng', l), language)
    const shot = async (name: string) => {
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${language}-${name}.png`, fullPage: true })
      await expectNoEnglish(page, words, name)
      await expectFits(page, name)
    }
    await page.goto('/play')
    // Stable lobby copy, not the one-frame “Conectando…” splash (mock auth is ready on first paint).
    await expect(page.getByRole('button', { name: words.lobby.startGame })).toBeVisible({ timeout: 120_000 })
    await expect(page.locator('html')).toHaveAttribute('lang', language === 'pt' ? 'pt-BR' : language)
    await page.getByRole('button', { name: words.bots.add }).click()
    await expect(page.getByText('(bot)').first()).toBeVisible()
    await shot('lobby')
    await page.getByRole('button', { name: words.lobby.startGame }).click()
    const clue = page.getByLabel(words.game.clueLabel)
    await expect(clue).toBeVisible({ timeout: 30_000 })
    await shot('clue')
    await clue.fill('zumbido')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('button', { name: words.clueReveal.callVote }).first()).toBeVisible({ timeout: 30_000 })
    await shot('table')
    await page.getByRole('button', { name: words.clueReveal.callVote }).first().click()
    const suspect = page.getByRole('radio', { disabled: false }).first()
    await expect(suspect).toBeVisible({ timeout: 30_000 })
    await shot('vote')
    await suspect.click()
    await page.getByRole('button', { name: words.voting.confirmVote.split(' ')[0] }).last().click()
    await expect(page.getByText(words.reveal.timelineTitle)).toBeVisible({ timeout: 60_000 })
    await shot('reveal')
    for (const path of ['/about', '/how-to-play', '/daily', '/tables', '/tutorial', '/nowhere']) {
      await page.goto(path)
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 30_000 })
      await shot(path.slice(1))
    }
  })
}
