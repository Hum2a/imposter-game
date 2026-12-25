import { AnimatePresence, motion } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'

import { ReactionBubble } from '@/components/ReactionBubble'
import { useStill } from '@/lib/comfort'
import { SECONDS } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { RING_WIDTH, pointerPath, ringHeight, seatPosition, seatsInRing, type SeatSize } from '@/lib/table-seats'

export type Seat = {
  id: string
  content: ReactNode
  className?: string
  /** 0 to 1: how suspicious the table is of them. Warms the card up. */
  heat?: number
  /** Nobody sits here yet. */
  empty?: boolean
}

type SeatedTableProps = {
  seats: Seat[]
  /** Sits at the bottom of the ring, nearest the viewer. */
  meId: string
  label: string
  centre: ReactNode
  /** Who is pointing at whom. Decorative: say it in the seat's own text too. */
  pointing?: Record<string, string>
  size?: SeatSize
}

/** Wide enough: seats around a felt table. Narrow, or a big crowd: a plain list of cards. */
export function SeatedTable({ seats, meId, label, centre, pointing = {}, size = 'full' }: SeatedTableProps) {
  const still = useStill()
  const count = seats.length
  const ring = seatsInRing(count)
  const height = ringHeight(count, size)
  const nearest = Math.max(0, seats.findIndex((s) => s.id === meId))
  const spot = new Map(seats.map((s, i) => [s.id, seatPosition(i - nearest, count, size)]))

  return (
    <div className="@container w-full">
      <div
        className={cn(ring && 'relative mx-auto @3xl:h-(--ring-h) @3xl:w-[46rem]')}
        style={{ '--ring-h': `${height / 16}rem` } as CSSProperties}
      >
        {ring ? (
          <div aria-hidden className="hidden @3xl:block">
            <div className="absolute inset-x-[15%] inset-y-[17%] rounded-[50%] border-[12px] border-rail bg-felt shadow-[inset_0_6px_24px_rgb(0_0_0/0.45),0_16px_30px_-12px_rgb(0_0_0/0.5)]" />
            <svg viewBox={`0 0 ${RING_WIDTH} ${height}`} className="absolute inset-0 size-full">
              <defs>
                <marker id="table-pointer" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M0 0L10 5L0 10z" className="fill-chalk" />
                </marker>
              </defs>
              {Object.entries(pointing).map(([from, to]) => {
                const a = spot.get(from)
                const b = spot.get(to)
                if (!a || !b) return null
                return (
                  <path
                    key={from}
                    data-pointer={`${from}>${to}`}
                    d={pointerPath(a, b, height)}
                    markerEnd="url(#table-pointer)"
                    className="fill-none stroke-chalk stroke-[4]"
                  />
                )
              })}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <p className="max-w-[32%] rounded-full bg-felt px-4 py-2 text-center font-display text-2xl leading-tight text-felt-ink">
                {centre}
              </p>
            </div>
          </div>
        ) : null}
        <ul
          aria-label={label}
          data-ring={ring || undefined}
          className={cn('group/table grid gap-3 @lg:grid-cols-2', ring ? '@3xl:block' : '@3xl:grid-cols-3')}
        >
          {/* Whoever leaves shrinks away while the others close the gap. */}
          <AnimatePresence initial={false}>
          {seats.map((seat) => {
            const { x, y } = spot.get(seat.id)!
            return (
              <motion.li
                key={seat.id}
                exit={seat.empty || still ? undefined : { opacity: 0, scale: 0.7 }}
                transition={{ duration: SECONDS.quick }}
                aria-hidden={seat.empty && !seat.content ? true : undefined}
                style={
                  {
                    '--x': `${(x / RING_WIDTH) * 100}%`,
                    '--y': `${(y / height) * 100}%`,
                    '--heat': seat.heat ?? 0,
                  } as CSSProperties
                }
                className={cn(
                  'relative flex min-w-0 flex-wrap items-center gap-2 rounded-lg border px-3 py-3 text-card-foreground motion-safe:transition-[left,top] motion-safe:duration-300',
                  seat.empty ? 'border-2 border-dashed bg-card' : 'seat-heat',
                  ring &&
                    '@3xl:absolute @3xl:left-(--x) @3xl:top-(--y) @3xl:w-44 @3xl:-translate-x-1/2 @3xl:-translate-y-1/2 @3xl:flex-col @3xl:flex-nowrap @3xl:gap-1.5 @3xl:px-2 @3xl:text-center',
                  seat.className
                )}
              >
                {seat.heat ? <span key={seat.heat} aria-hidden className="seat-pulse" /> : null}
                {seat.content}
                {seat.empty ? null : <ReactionBubble playerId={seat.id} />}
              </motion.li>
            )
          })}
          </AnimatePresence>
        </ul>
      </div>
    </div>
  )
}
