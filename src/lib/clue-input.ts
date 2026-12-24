/** Match server `CLUE_STRICT_WORD` / `\p{L}+` clue validation for draft input. */
export function sanitizeClueDraft(
  raw: string,
  strictLettersOnly: boolean,
  emojiOnly = false,
  maxLen = 40
): string {
  let s = raw.replace(/\s/g, '').slice(0, maxLen)
  if (emojiOnly) {
    return s.replace(
      /(?!\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\uFE0F|\u200D)./gu,
      ''
    )
  }
  if (strictLettersOnly) {
    s = s.replace(/[^\p{L}]/gu, '')
  }
  return s
}
