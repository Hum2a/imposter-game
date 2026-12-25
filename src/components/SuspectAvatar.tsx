import type { CSSProperties, ReactNode } from 'react'

import type { Suspect } from '@/lib/suspect-avatar'
import { cn } from '@/lib/utils'

/* Drawn on a 64 by 64 board. Shapes are big and outlined so they survive at 24px. */
const INK = '#1d1a16'
const line = { fill: 'none', stroke: INK, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const solid = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' } as const

const SKINS = ['#f6d3b3', '#e0ac7e', '#b97a4b', '#7d4c2e', '#a8d08d', '#9cc9e8', '#d9b3e6', '#f2c14e']

/** [coat, backdrop] */
const COATS = [
  ['#b3261e', '#f7c9b6'],
  ['#1f6b45', '#cfe8c6'],
  ['#2c4a8a', '#c4d7f2'],
  ['#c98a1b', '#fbe6ae'],
  ['#5c3a86', '#dccbef'],
  ['#3a3a40', '#d3d3d6'],
  ['#1b7f86', '#bfe6e4'],
  ['#8a5a34', '#ead6bd'],
] as const

/** Open eyes blink where a face is `lively` (src/index.css). */
const eyes = (left: ReactNode, right: ReactNode) => (
  <g className="blink">
    {left}
    {right}
  </g>
)
const dots = eyes(<circle cx="25" cy="33" r="2.6" fill={INK} />, <circle cx="39" cy="33" r="2.6" fill={INK} />)

const FACES: ReactNode[] = [
  <>{dots}<path d="M25 42q7 6 14 0" {...line} /></>,
  <>{dots}<path d="M26 43h12" {...line} /></>,
  <>{dots}<path d="M20 28l8 2M44 28l-8 2M26 44q6-5 12 0" {...line} /></>,
  <>{eyes(<path d="M21 33h8" {...line} />, <circle cx="39" cy="33" r="2.6" fill={INK} />)}<path d="M27 42q7 4 11-2" {...line} /></>,
  <>
    {eyes(
      <><circle cx="25" cy="33" r="4.5" fill="#fff" {...solid} /><circle cx="27" cy="33" r="1.8" fill={INK} /></>,
      <><circle cx="39" cy="33" r="4.5" fill="#fff" {...solid} /><circle cx="41" cy="33" r="1.8" fill={INK} /></>
    )}
    <ellipse cx="32" cy="44" rx="3" ry="3.5" fill={INK} />
  </>,
  <><path d="M21 34q4-5 8 0M35 34q4-5 8 0" {...line} /><path d="M24 40h16q-2 8-8 8t-8-8z" fill="#fff" {...solid} /></>,
  <><path d="M21 33h8M35 33h8M28 43h8" {...line} /></>,
  <>{dots}<path d="M20 27q5-3 9 0M36 25q5-2 8 2M27 44q6 1 11-4" {...line} /></>,
]

const HATS: ReactNode[] = [
  null,
  // Fedora
  <><path d="M20 20q1-13 7-12 5 3 10 0 6-1 7 12z" fill="#5b4a3a" {...solid} /><path d="M20 17h24v4H20z" fill={INK} /><path d="M9 22q23-6 46 0-23 6-46 0z" fill="#5b4a3a" {...solid} /></>,
  // Beanie
  <><path d="M16 23q0-16 16-16t16 16z" fill="#d9572b" {...solid} /><path d="M14 19h36v6H14z" fill="#f3e3c3" {...solid} /><circle cx="32" cy="6" r="4" fill="#f3e3c3" {...solid} /></>,
  // Top hat
  <><path d="M20 20V3h24v17z" fill="#2b2b33" {...solid} /><path d="M20 14h24v5H20z" fill="#b3261e" /><path d="M11 19h42v4H11z" fill="#2b2b33" {...solid} /></>,
  // Cap
  <><path d="M16 23q0-14 16-14t16 14z" fill="#2c6fb3" {...solid} /><path d="M32 23q18-3 27 3-12 1-27 0z" fill="#1d4f85" {...solid} /></>,
  // Crown
  <path d="M17 23l-3-16 10 7 8-11 8 11 10-7-3 16z" fill="#f2c12e" {...solid} />,
  // Party hat
  <><path d="M20 23L32 2l12 21z" fill="#e85d9a" {...solid} /><path d="M25 14l13 1M22 20l20-1" stroke="#fff" strokeWidth="2.5" /><circle cx="32" cy="3" r="3" fill="#f2c12e" {...solid} /></>,
  // Bucket hat
  <><path d="M20 19l3-11h18l3 11z" fill="#7f9a4a" {...solid} /><path d="M20 18h24l7 9q-19-5-38 0z" fill="#96b35c" {...solid} /></>,
  // Quiff
  <path d="M15 27q-3-18 14-19 14-6 20 5 2 7-1 13-4-7-13-7-13 0-20 8z" fill="#4a2a1a" {...solid} />,
  // Long hair
  <path d="M12 46q-5-37 20-38 25 1 20 38-6 2-8-3 4-13-1-21-10 3-22 0-5 8-1 21-2 5-8 3z" fill="#a8481f" {...solid} />,
]

const EXTRAS: ReactNode[] = [
  null,
  // Round glasses
  <><circle cx="25" cy="33" r="6" {...line} /><circle cx="39" cy="33" r="6" {...line} /><path d="M31 33h2" {...line} /></>,
  // Shades
  <><path d="M18 29h13v4q0 5-6 5t-7-5zM33 29h13v4q0 5-7 5t-6-5z" fill={INK} /><path d="M16 29h32" {...line} /></>,
  // Moustache
  <path d="M32 40q-5-4-9 0-3 3-6 0 2 7 9 6 4 0 6-3 2 3 6 3 7 1 9-6-3 3-6 0-4-4-9 0z" fill="#4a2a1a" />,
  // Monocle
  <><circle cx="39" cy="33" r="6.5" fill="#ffffff66" stroke="#c98a1b" strokeWidth="2.5" /><path d="M44 38q3 8 0 14" fill="none" stroke="#c98a1b" strokeWidth="1.8" /></>,
  // Bandit mask
  <><path fillRule="evenodd" d="M15 28q17-4 34 0v7q-8 6-14 1h-6q-6 5-14-1zM25 29.5a3.6 3.6 0 100 7 3.6 3.6 0 000-7zM39 29.5a3.6 3.6 0 100 7 3.6 3.6 0 000-7z" fill={INK} /></>,
  // Plaster on the cheek
  <g transform="rotate(-28 43 41)"><rect x="37" y="38.5" width="12" height="5.5" rx="2.5" fill="#f3dcb8" {...solid} strokeWidth={1.5} /><path d="M41.5 39v4.5M44.5 39v4.5" stroke={INK} strokeWidth="1" /></g>,
  // Beard
  <path fillRule="evenodd" d="M15.5 36q4 4 9 2 7-3 15 0 5 2 9-2 0 20-16.5 20T15.5 36zM26 42q6 5 12 0-6-2.5-12 0z" fill="#6b3f22" {...solid} />,
]

export function SuspectAvatar({ suspect, size = 40, className, style }: { suspect: Suspect; size?: number; className?: string; style?: CSSProperties }) {
  const [coat, backdrop] = COATS[suspect.coat]!
  return (
    <svg aria-hidden viewBox="0 0 64 64" style={{ ...style, width: `${size / 16}rem`, height: `${size / 16}rem` }} className={cn('shrink-0 rounded-full', className)}>
      <rect width="64" height="64" fill={backdrop} />
      <path d="M6 66q2-15 18-16h16q16 1 18 16z" fill={coat} {...solid} />
      <path d="M24 50l8 9 8-9" fill="#fff" {...solid} />
      <path d="M15 32q0-18 17-18t17 18q0 21-17 21T15 32z" fill={SKINS[suspect.skin]} {...solid} />
      {FACES[suspect.face]}
      {EXTRAS[suspect.extra]}
      {HATS[suspect.hat]}
    </svg>
  )
}
