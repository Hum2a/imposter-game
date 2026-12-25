/** Every language the game speaks. Each needs `locales/<code>.json` and a name under `lang` in all of them. */
export const LANGUAGES = ['en', 'es', 'pt'] as const
export type Language = (typeof LANGUAGES)[number]

/** `pt-BR` and `pt_PT` are both `pt`; anything we do not speak is null. */
export function asLanguage(tag: string | null | undefined): Language | null {
  const code = tag?.slice(0, 2).toLowerCase()
  return LANGUAGES.find((l) => l === code) ?? null
}

/** The saved choice, then the first of the player's own languages we speak. */
export function pickLanguage(saved: string | null, spoken: readonly string[]): Language {
  return asLanguage(saved) ?? spoken.map(asLanguage).find((l) => l !== null) ?? 'en'
}
