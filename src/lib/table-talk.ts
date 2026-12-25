/** Long enough to read it, answer it and be accused of lying. */
export const TALK_MS = 20_000
export const TALK_PROMPTS = 12

/** Which prompt to show on a turn: q1 to q12, round and round. */
export const talkPrompt = (turn: number) => `q${(turn % TALK_PROMPTS) + 1}`

/** Empty chairs to set out: enough for a proper game, then one spare while the ring has room. */
export function emptySeats(seated: number): number {
  if (seated < 4) return 4 - seated
  return seated < 8 ? 1 : 0
}
