import { useState, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'motion/react'

import { Avatar } from '@/components/Avatar'
import { Shatter, Confetti } from '@/components/fun/VerdictEffects'
import { Button } from '@/components/ui/button'
import { useStill } from '@/lib/comfort'
import { SPRING } from '@/lib/motion'

type Movement = {
  name: string
  /** Its @keyframes in src/index.css, or the spring in src/lib/motion.ts. */
  from: string[]
  where: string
  /** At Calm. At None everything is simply in its last place. */
  calm: string
  show: ReactNode
}

const face = <Avatar user={{ id: 'g', name: 'Ada', avatar: 's:01131' }} size={64} />

function Springy({ from, spring }: { from: Record<string, number>; spring: (typeof SPRING)[keyof typeof SPRING] }) {
  const still = useStill()
  return (
    <motion.div initial={still ? false : from} animate={{ rotateY: 0, scale: 1, opacity: 1 }} transition={spring} className="card-back size-20 rounded-lg border-2 border-border" />
  )
}

/** Everything that moves by our own hand. `tests/motion.test.ts` fails when a new @keyframes is missing here. */
const MOVEMENTS: Movement[] = [
  { name: 'Card flip', from: ['SPRING.flip'], where: 'The secret word, clues, the unmasking', calm: 'The same: it is how the game shows a card', show: <Springy from={{ rotateY: -90 }} spring={SPRING.flip} /> },
  { name: 'Pop', from: ['SPRING.pop'], where: 'Reactions, awards, badges, the crown moving on', calm: 'The same', show: <Springy from={{ scale: 0.7, opacity: 0 }} spring={SPRING.pop} /> },
  { name: 'Stamp', from: ['stamp'], where: 'Your vote, the verdict, a tie', calm: 'The same', show: <span className="stamp text-2xl motion-safe:animate-stamp">Caught</span> },
  { name: 'Idle sway', from: ['idle-sway'], where: 'Faces in the lobby', calm: 'Nothing', show: <span className="idle-sway">{face}</span> },
  { name: 'Blink', from: ['blink'], where: 'Faces in the lobby and on the clue table', calm: 'Nothing', show: <span className="lively">{face}</span> },
  { name: 'Hop', from: ['hop'], where: 'Somebody is ready, or has voted', calm: 'Nothing: the badge says it', show: <span className="hop">{face}</span> },
  { name: 'Shiver', from: ['shiver'], where: 'A new mark of suspicion', calm: 'Nothing: the card turns redder', show: <span className="shiver" style={{ '--marks': 5 } as CSSProperties}>{face}</span> },
  { name: 'Heat ring', from: ['seat-pulse'], where: 'A new mark of suspicion', calm: 'Nothing: the card turns redder', show: <span className="relative block rounded-lg p-4">{face}<span className="seat-pulse" /></span> },
  { name: 'Typed clue', from: ['typed'], where: 'A clue as it turns over', calm: 'The card only turns', show: <span className="evidence-tag"><span className="typed">marmalade</span></span> },
  { name: 'Between phases', from: ['phase-away', 'phase-dealt', 'phase-fade'], where: 'Every change of phase. Faces travel to their next place', calm: 'The screens fade, and faces stay put', show: null },
  { name: 'Felt banner', from: ['phase-banner'], where: 'Names the next phase', calm: 'Nothing: the title says it', show: null },
  { name: 'Empty table', from: ['breathe'], where: 'While you wait for a seat', calm: 'It keeps still', show: <div className="empty-table !w-32 !border-4" /> },
  { name: 'Clock beat', from: ['timer-beat'], where: 'The last ten seconds', calm: 'The same: it is a warning', show: <span className="timer-urgent font-display text-3xl">7</span> },
  { name: 'Confetti', from: ['confetti-fall'], where: 'You won', calm: 'Nothing', show: <Confetti /> },
  { name: 'Shatter', from: [], where: 'You lost', calm: 'Nothing', show: <Shatter /> },
]

export function Movements() {
  const [round, setRound] = useState(0)
  return (
    <section id="Movement" className="flex flex-col gap-3">
      <h2 className="!m-0">Movement</h2>
      <p className="text-sm text-muted-foreground">Change Comfort at the top to see Calm and None.</p>
      <Button type="button" className="min-h-11 self-start" onClick={() => setRound((r) => r + 1)}>Play again</Button>
      <ul key={round} className="grid gap-4 sm:grid-cols-2">
        {MOVEMENTS.map((m) => (
          <li key={m.name} className="flex flex-col gap-2 rounded-lg border border-border p-4 text-sm">
            <h3 className="font-semibold text-foreground">{m.name}</h3>
            <div className="relative flex min-h-24 items-center justify-center overflow-hidden">{m.show ?? <span className="text-muted-foreground">Start a round to see it</span>}</div>
            <p className="text-foreground">{m.where}.</p>
            <p className="text-muted-foreground">Calm: {m.calm}.</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
