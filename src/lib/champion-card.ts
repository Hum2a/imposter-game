import type { Standing } from '../types/game'
import { CARD_GOLD, CARD_INK, cardFont, feltCard } from './card-canvas.ts'

/** Best first; 0 is a true tie. Must match `compareStandings` in server/src/game-rules.ts. */
export const compareStandings = (a: Standing, b: Standing) =>
  b.points - a.points || (b.wins ?? 0) - (a.wins ?? 0) || (b.votes ?? 0) - (a.votes ?? 0)

export type ChampionCard = {
  heading: string
  /** Up to three lines, best first. */
  rows: { name: string; points: string }[]
  url: string
}

export const championText = (card: ChampionCard) =>
  [`🏆 ${card.heading}`, ...card.rows.map((r) => `${r.name}: ${r.points}`), card.url].join('\n')

/** 1200 by 630 PNG. Null when the browser cannot draw it. */
export async function championImage(card: ChampionCard): Promise<Blob | null> {
  const felt = await feltCard(1200, 630)
  if (!felt) return null
  const { ctx } = felt
  ctx.font = cardFont(100)
  ctx.fillText('🏆', 600, 165)
  ctx.fillStyle = CARD_GOLD
  ctx.font = cardFont(60, true)
  ctx.fillText(card.heading, 600, 260, 1080)
  ctx.fillStyle = CARD_INK
  card.rows.forEach((row, i) => {
    const y = 350 + i * 66
    ctx.font = cardFont(i === 0 ? 44 : 38)
    ctx.textAlign = 'left'
    ctx.fillText(row.name, 260, y, 450)
    ctx.textAlign = 'right'
    ctx.fillText(row.points, 940, y, 220)
  })
  ctx.textAlign = 'center'
  ctx.fillStyle = CARD_GOLD
  ctx.font = cardFont(30)
  ctx.fillText(card.url, 600, 565, 1080)
  return felt.done()
}
