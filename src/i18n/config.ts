import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import { LANGUAGES, pickLanguage, type Language } from './languages'
import en from './locales/en.json'

const STORAGE_KEY = 'i18nextLng'

/** English comes with the page. The others are fetched when somebody needs them. */
const FILES: Record<Exclude<Language, 'en'>, () => Promise<{ default: unknown }>> = {
  es: () => import('./locales/es.json'),
  pt: () => import('./locales/pt.json'),
}

void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: [...LANGUAGES],
  resources: { en: { translation: en } },
  interpolation: { escapeValue: false },
})

async function show(language: Language): Promise<void> {
  if (language !== 'en' && !i18n.hasResourceBundle(language, 'translation')) {
    i18n.addResourceBundle(language, 'translation', (await FILES[language]()).default)
  }
  await i18n.changeLanguage(language)
  document.documentElement.lang = language === 'pt' ? 'pt-BR' : language
}

function saved(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Settles once the player's language is ready. If its file cannot be fetched, the game stays in English. */
export const languageReady = show(pickLanguage(saved(), window.navigator.languages ?? [])).catch(() => {})

export async function setLanguage(language: Language): Promise<void> {
  try {
    window.localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Private windows may refuse; the choice still holds for this visit.
  }
  await show(language).catch(() => {})
}

export default i18n
