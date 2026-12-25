import { expect, test } from '@playwright/test'
import { useFreshMockRoom } from './mock-room'

/** Each one runs script, loads something or changes the page if it is ever treated as more than text. */
const NAMES = [
  '<img src=x onerror=window.__hit=1>',
  '<script>window.__hit=1</script>',
  '"><svg onload=window.__hit=1>',
  "';window.__hit=1;//",
  '{{constructor.constructor("__hit=1")()}}',
  '<style>*{display:none!important}</style>',
  '<iframe srcdoc="<p>__hit">',
  '{{name}} $t(app.title) <1>x</1>',
]
const PICTURES = ['../attachments/1/2/rude.png?', 'x" onerror="window.__hit=1', 'javascript:window.__hit=1', 'https://evil.example/a.png', 'data:text/html,x', 'd:12345:../../x', '', 'p:../x']

test('names, pictures and words that are really code stay text from the lobby to the result', async ({ page, baseURL }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== baseURL && !/^(127\.0\.0\.1|localhost)$/.test(url.hostname)) outside.push(request.url())
  })
  page.on('dialog', () => outside.push('dialog'))
  await useFreshMockRoom(page, 'e2e-hostile')
  await page.addInitScript(() => window.localStorage.setItem('i18nextLng', 'en'))
  let address = ''
  page.on('websocket', (ws) => (address ||= ws.url()))
  await page.goto('/play')
  await expect(page.getByText('Waiting for players')).toBeVisible({ timeout: 60_000 })

  // The others sit down without a browser of their own, so nothing cleans the names on the way.
  await page.evaluate(
    ({ address, names, pictures }) => {
      const base = address.split('?')[0]
      names.forEach((name, i) => {
        const ws = new WebSocket(base)
        const id = `hostile-${i}`
        const say = (message: object) => ws.send(JSON.stringify(message))
        ws.onopen = () => say({ type: 'JOIN', userId: id, name, avatar: pictures[i], seatKey: `hostile-seat-key-0000000${i}`, protocol: 99 })
        let did = ''
        ws.onmessage = (event) => {
          const state = JSON.parse(String(event.data)) as { phase?: string }
          if (!state.phase || state.phase === did) return
          did = state.phase
          if (did === 'clue_write') say({ type: 'SUBMIT_CLUE', text: 'crispy' })
          if (did === 'voting') say({ type: 'CAST_VOTE', targetId: id === 'hostile-0' ? 'hostile-1' : 'hostile-0' })
        }
      })
    },
    { address, names: NAMES, pictures: PICTURES }
  )
  const game = page.locator('#game')
  for (const name of NAMES) await expect(game.getByText(name.slice(0, 40).trim(), { exact: true }).first()).toBeVisible({ timeout: 20_000 })

  const untouched = async (where: string) => {
    expect(await page.evaluate(() => '__hit' in window), where).toBe(false)
    expect(await page.locator('img[src="x"], iframe[srcdoc], svg[onload], [onerror]').count(), where).toBe(0)
    await expect(page.locator('body'), where).toBeVisible()
    expect(outside, where).toEqual([])
  }
  await untouched('lobby')

  await page.evaluate(
    ({ address, id }) => {
      // The host's own words are typed text too.
      const ws = new WebSocket(address.split('?')[0])
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'JOIN', userId: id, name: 'Host', seatKey: localStorage.getItem('imposter-seat-key'), protocol: 99 }))
        for (const message of [
          { type: 'SET_GAME_SETTINGS', maxClueRounds: 1, voteSeconds: 15, finalGuess: false },
          { type: 'SET_NEXT_WORDS', word: '<img src=x onerror=window.__hit=1>', imposterWord: '<svg onload=window.__hit=1>', category: '<b onclick=1>c</b>' },
          { type: 'START_GAME' },
        ]) ws.send(JSON.stringify(message))
      }
    },
    { address, id: 'mock-user' }
  )
  await game.getByLabel('Clue word').fill('noisy')
  await untouched('clue')
  await game.getByRole('button', { name: 'Submit clue' }).click()
  await game.getByRole('button', { name: /Continue|vote/i }).first().click({ timeout: 20_000 })
  await expect(page.getByText('<img src=x onerror=window.__hit=1>').first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText(/New round|Next round|Play again/i).first()).toBeVisible({ timeout: 60_000 })
  await untouched('result')
})
