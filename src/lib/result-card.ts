import { CARD_GOLD, CARD_INK, cardFont, feltCard } from './card-canvas.ts'

/** Only what everybody at the table already saw. No room code and no ids. */
export type ResultCard = {
  verdict: string
  imposters: string
  words: { label: string; word: string }[]
  awards: { title: string; names: string }[]
  scores: { name: string; points: string }[]
  url: string
}

export const resultText = (card: ResultCard) =>
  [
    `🕵️ ${card.verdict}`,
    card.imposters,
    ...card.words.map((w) => `${w.label}: ${w.word}`),
    ...card.awards.map((a) => `🏅 ${a.title}: ${a.names}`),
    ...card.scores.map((s) => `${s.name}: ${s.points}`),
    card.url,
  ].join('\n')

/** Splits at the space nearest the middle. */
export function halves(text: string): string[] {
  const gaps = [...text.matchAll(/ /g)].map((m) => m.index)
  if (gaps.length === 0) return [text]
  const middle = text.length / 2
  const at = gaps.reduce((best, gap) => (Math.abs(gap - middle) < Math.abs(best - middle) ? gap : best))
  return [text.slice(0, at), text.slice(at + 1)]
}

const loadPicture = (svg: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })

/** 1080 by 1350 PNG, which fills a phone in a chat. `faces` are SVG drawings of the imposters. */
export async function resultImage(card: ResultCard, faces: string[]): Promise<Blob | null> {
  const felt = await feltCard(1080, 1350)
  if (!felt) return null
  const { ctx } = felt
  /** Shrinks until it fits, so a long word never gets squashed. */
  const write = (text: string, x: number, y: number, size: number, width: number, display = false) => {
    let px = size
    do ctx.font = cardFont(px, display)
    while (ctx.measureText(text).width > width && --px > 16)
    ctx.fillText(text, x, y, width)
  }

  ctx.fillStyle = CARD_GOLD
  write(card.verdict, 540, 140, 68, 940, true)

  const drawn = (await Promise.all(faces.map(loadPicture))).filter((face) => face !== null)
  const size = 230
  drawn.forEach((face, i) => {
    const x = 540 + (i - (drawn.length - 1) / 2) * (size + 40)
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, 300, size / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(face, x - size / 2, 300 - size / 2, size, size)
    ctx.restore()
    ctx.strokeStyle = CARD_INK
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.arc(x, 300, size / 2, 0, Math.PI * 2)
    ctx.stroke()
  })
  ctx.fillStyle = CARD_INK
  write(card.imposters, 540, 475, 40, 940)

  card.words.forEach(({ label, word }, i) => {
    const x = i === 0 ? 70 : 550
    ctx.fillStyle = CARD_INK
    ctx.beginPath()
    ctx.roundRect(x, 520, 460, 180, 22)
    ctx.fill()
    ctx.fillStyle = '#3f4a43'
    write(label, x + 230, 575, 30, 420)
    ctx.fillStyle = i === 0 ? '#005e38' : '#a81c16'
    ctx.font = cardFont(34, true)
    const lines = ctx.measureText(word).width > 420 ? halves(word) : [word]
    lines.forEach((line, n) => write(line, x + 230, lines.length > 1 ? 630 + n * 42 : 655, lines.length > 1 ? 34 : 56, 420, true))
  })

  const rows = [
    ...card.awards.map((a) => [a.title, a.names] as const),
    ...card.scores.map((s) => [s.name, s.points] as const),
  ]
  rows.forEach(([left, right], i) => {
    const y = 775 + i * 58 + (i >= card.awards.length ? 22 : 0)
    ctx.fillStyle = i < card.awards.length ? CARD_GOLD : CARD_INK
    ctx.textAlign = 'left'
    write(left, 80, y, 34, 430)
    ctx.fillStyle = CARD_INK
    ctx.textAlign = 'right'
    write(right, 1000, y, 34, 460)
  })
  ctx.textAlign = 'center'
  ctx.fillStyle = CARD_GOLD
  write(card.url, 540, 1290, 34, 940)
  return felt.done()
}
