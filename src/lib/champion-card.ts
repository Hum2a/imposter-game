import type { Standing } from '../types/game'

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
export function championImage(card: ChampionCard): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  const font = (weight: number, size: number) => `${weight} ${size}px system-ui, sans-serif`
  const background = ctx.createLinearGradient(0, 0, 1200, 630)
  background.addColorStop(0, '#0a0a0f')
  background.addColorStop(1, '#3b1d6e')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 1200, 630)
  ctx.textAlign = 'center'
  ctx.font = font(400, 110)
  ctx.fillText('🏆', 600, 150)
  ctx.fillStyle = '#ffffff'
  ctx.font = font(700, 64)
  ctx.fillText(card.heading, 600, 250, 1080)
  card.rows.forEach((row, i) => {
    const y = 345 + i * 70
    ctx.font = font(i === 0 ? 700 : 500, 40)
    ctx.textAlign = 'left'
    ctx.fillText(row.name, 260, y, 450)
    ctx.textAlign = 'right'
    ctx.fillText(row.points, 940, y, 220)
  })
  ctx.textAlign = 'center'
  ctx.fillStyle = '#c4b5fd'
  ctx.font = font(500, 30)
  ctx.fillText(card.url, 600, 585, 1080)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}
