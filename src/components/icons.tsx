import type { ReactNode, SVGProps } from 'react'

/**
 * The game's own signs, drawn like the Lucide ones beside them: a 24 grid, 2 wide lines, round ends, one colour.
 * Give them a size with a class (`size-4`). They are decoration: say it in words too.
 */
function sign(children: ReactNode) {
  return function Sign(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
        {children}
      </svg>
    )
  }
}

/** Shifty's card, hat pulled down, one eye on you. */
export const ImposterIcon = sign(
  <>
    <path d="M2 9h20" />
    <path d="M6.5 9 8 3.5c1.3 1 2.6 1 4 0 1.4 1 2.7 1 4 0L17.5 9" />
    <path d="M6 9v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V9" />
    <path d="M9.5 13.5h.01M14.5 13.5h.01" strokeWidth="2.5" />
    <path d="M10 17.5c1.5.7 2.7.4 4-.7" />
  </>
)

/** An evidence tag with one word on it. */
export const ClueIcon = sign(
  <>
    <path d="M8 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5-7z" />
    <path d="M8.5 12h.01" strokeWidth="2.5" />
    <path d="M12.5 10h5M12.5 14h3" />
  </>
)

/** A folded paper going into the box. */
export const VoteIcon = sign(
  <>
    <path d="M3 12h18v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M7 12V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v7" />
    <path d="m10 6 4 4M14 6l-4 4" />
  </>
)

/** Two eyes, looking sideways. */
export const SuspicionIcon = sign(
  <>
    <ellipse cx="6.5" cy="13" rx="4.5" ry="5" />
    <ellipse cx="17.5" cy="13" rx="4.5" ry="5" />
    <path d="M8.5 14h.01M19.5 14h.01" strokeWidth="3.5" />
    <path d="m3 5 6 1.5M21 5l-6 1.5" />
  </>
)
