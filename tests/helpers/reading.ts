/** Rough count, good enough to compare lines: groups of vowels, without a silent e at the end. */
const syllables = (word: string) => {
  const w = word.toLowerCase().replace(/[^a-z]/g, '')
  if (w.length <= 3) return 1
  return Math.max(1, (w.replace(/(?:[^laeiouy]es|[^td]ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g) ?? []).length)
}

/** The Flesch-Kincaid school year: 6 means an eleven-year-old can read it. Values in {{…}} count as a short word. */
export function schoolYear(text: string) {
  const plain = text.replace(/\{\{\w+\}\}/g, 'Sam').replace(/<[^>]+>/g, '')
  const words = plain.match(/[\p{L}’'0-9-]+/gu) ?? []
  const sentences = Math.max(1, (plain.match(/[.!?:](?=\s|$)/g) ?? []).length)
  if (!words.length) return 0
  return 0.39 * (words.length / sentences) + 11.8 * (words.reduce((n, w) => n + syllables(w), 0) / words.length) - 15.59
}
export const wordCount = (text: string) => (text.match(/[\p{L}’'0-9-]+/gu) ?? []).length
