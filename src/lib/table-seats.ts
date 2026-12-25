/** Geometry for the seated table, in pixels at the default font size. */
export const RING_WIDTH = 736
/** More than this and the cards would overlap, so a big crowd gets a grid. */
export const MAX_RING_SEATS = 8

const HALF_SEAT_W = 92
const HALF_SEAT_H = 104

export type Point = { x: number; y: number }

export const seatsInRing = (count: number) => count >= 2 && count <= MAX_RING_SEATS

/** Lobby seats hold less, so their rows sit closer together. */
const ROW_GAP = { full: 224, compact: 152 }
export type SeatSize = keyof typeof ROW_GAP

const MID = RING_WIDTH / 2
/** Each seat as [x, row], clockwise from the viewer at the bottom. */
const SLOTS: Record<number, [number, number][]> = {
  2: [[MID, 1], [MID, 0]],
  3: [[MID, 1], [160, 0], [576, 0]],
  4: [[MID, 2], [92, 1], [MID, 0], [644, 1]],
  5: [[MID, 2], [92, 1], [238, 0], [498, 0], [644, 1]],
  6: [[MID, 2], [92, 1], [178, 0], [MID, 0], [558, 0], [644, 1]],
  7: [[238, 2], [92, 1], [178, 0], [MID, 0], [558, 0], [644, 1], [498, 2]],
  8: [[MID, 2], [178, 2], [92, 1], [178, 0], [MID, 0], [558, 0], [644, 1], [558, 2]],
}

export function ringHeight(count: number, size: SeatSize = 'full'): number {
  return ROW_GAP[size] * (count <= 3 ? 2 : 3)
}

/** Seat 0 is nearest the viewer; the rest go round clockwise. */
export function seatPosition(index: number, count: number, size: SeatSize = 'full'): Point {
  const [x, row] = SLOTS[count]?.[((index % count) + count) % count] ?? [MID, 0]
  return { x, y: ROW_GAP[size] * (row + 0.5) }
}

/** Bends over the felt and stops at the edge of the target's card. */
export function pointerPath(from: Point, to: Point, height: number): string {
  // Bent to one side, so two people pointing at each other get two arrows.
  const mid = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.12, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.12 }
  const c = { x: mid.x + (RING_WIDTH / 2 - mid.x) * 0.55, y: mid.y + (height / 2 - mid.y) * 0.55 }
  const at = (t: number): Point => ({
    x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * c.x + t * t * to.x,
    y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * c.y + t * t * to.y,
  })
  const points: Point[] = []
  for (let i = 0; i <= 40; i++) {
    const p = at(i / 40)
    if (Math.abs(p.x - to.x) < HALF_SEAT_W && Math.abs(p.y - to.y) < HALF_SEAT_H) break
    points.push(p)
  }
  return points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
}
