export const CARD_INK = '#fff8e1'
export const CARD_GOLD = '#ffd24a'

/** Font for a canvas. `display` is the headline face, loaded by `feltCard`. */
export const cardFont = (size: number, display = false) =>
  display ? `400 ${size}px "Alfa Slab One", Rockwell, serif` : `600 ${size}px system-ui, "Segoe UI", sans-serif`

/** A felt table with a stitched edge to draw on. Null when the browser has no canvas. */
export async function feltCard(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // A canvas does not wait for fonts.
  await document.fonts?.load(cardFont(40, true)).catch(() => {})
  const felt = ctx.createRadialGradient(width / 2, height * 0.35, 40, width / 2, height / 2, Math.max(width, height) * 0.75)
  felt.addColorStop(0, '#0b7a4b')
  felt.addColorStop(1, '#013d26')
  ctx.fillStyle = felt
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = 'rgba(255, 248, 225, 0.45)'
  ctx.lineWidth = 4
  ctx.setLineDash([18, 12])
  ctx.strokeRect(28, 28, width - 56, height - 56)
  ctx.setLineDash([])
  ctx.fillStyle = CARD_INK
  ctx.textAlign = 'center'
  return { ctx, done: () => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png')) }
}
