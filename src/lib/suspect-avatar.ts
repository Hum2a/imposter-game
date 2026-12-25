/** The layers of a suspect, in token order, and how many of each there are. The drawings are in `SuspectAvatar`. */
export const SUSPECT_PARTS = { skin: 8, face: 8, hat: 10, extra: 8, coat: 8 } as const

export type SuspectPart = keyof typeof SUSPECT_PARTS
export type Suspect = Record<SuspectPart, number>

export const SUSPECT_LAYERS = Object.keys(SUSPECT_PARTS) as SuspectPart[]

const make = (pick: (options: number, layer: number) => number): Suspect =>
  Object.fromEntries(SUSPECT_LAYERS.map((part, i) => [part, pick(SUSPECT_PARTS[part], i)])) as Suspect

/** `s:20314`: one digit per layer. Null for anything we cannot draw. */
export function parseSuspect(token: string | null | undefined): Suspect | null {
  const digits = /^s:(\d{5})$/.exec(token ?? '')?.[1]
  if (!digits) return null
  const suspect = make((_, i) => Number(digits[i]))
  return SUSPECT_LAYERS.every((part) => suspect[part] < SUSPECT_PARTS[part]) ? suspect : null
}

export function suspectToken(suspect: Suspect): string {
  return `s:${SUSPECT_LAYERS.map((part) => suspect[part]).join('')}`
}

export function randomSuspect(): Suspect {
  return make((options) => Math.floor(Math.random() * options))
}

/** The same id always gets the same face, for players without a picture. */
export function suspectFor(id: string): Suspect {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619) >>> 0
  return make((options) => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0
    return (hash >>> 8) % options
  })
}
