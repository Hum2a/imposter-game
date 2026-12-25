/** Every theme, in menu order. `rate` tunes the game sounds: below 1 is lower, above 1 is brighter. */
export const THEMES = [
  { id: 'system', group: 'classic', label: 'system', dark: null },
  { id: 'light', group: 'classic', label: 'light', dark: false },
  { id: 'dark', group: 'classic', label: 'dark', dark: true },
  { id: 'noir', group: 'tables', label: 'noir', dark: true, rate: 0.75 },
  { id: 'neon-casino', group: 'tables', label: 'neonCasino', dark: true, rate: 1.25 },
  { id: 'cosy-pub', group: 'tables', label: 'cosyPub', dark: false, rate: 0.88 },
  { id: 'space-station', group: 'tables', label: 'spaceStation', dark: true, rate: 1.5 },
  { id: 'among-us', group: 'darkStyles', label: 'amongUs', dark: true },
  { id: 'midnight', group: 'darkStyles', label: 'midnight', dark: true },
  { id: 'brand', group: 'darkStyles', label: 'brand', dark: true },
  { id: 'dawn', group: 'lightStyles', label: 'dawn', dark: false },
  { id: 'sand', group: 'lightStyles', label: 'sand', dark: false },
  { id: 'lavender', group: 'lightStyles', label: 'lavender', dark: false },
  { id: 'ocean', group: 'lightStyles', label: 'ocean', dark: false },
] as const satisfies readonly { id: string; group: string; label: string; dark: boolean | null; rate?: number }[]

export type UiThemeId = (typeof THEMES)[number]['id']

const themeOf = (id: UiThemeId) => THEMES.find((theme) => theme.id === id)!

const STORAGE_KEY = 'imposter-ui-theme'
const LEGACY_STORAGE_KEY = 'imposter-theme-preference'

export function isUiThemeId(v: string | null): v is UiThemeId {
  return THEMES.some((theme) => theme.id === v)
}

function readUiTheme(): UiThemeId {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (isUiThemeId(v)) return v
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (legacy === 'light' || legacy === 'dark' || legacy === 'system') return legacy
  } catch {
    /* ignore */
  }
  return 'system'
}

function isEffectiveDark(id: UiThemeId): boolean {
  return themeOf(id).dark ?? window.matchMedia('(prefers-color-scheme: dark)').matches
}

/** How fast to play the game sounds, so each table has its own voice. */
export function themeSoundRate(id: UiThemeId = readUiTheme()): number {
  const theme = themeOf(id)
  return 'rate' in theme ? theme.rate : 1
}

/** Apply `data-ui-theme`, `dark` class, and default-token reset for classic modes. */
export function applyUiTheme(id: UiThemeId = readUiTheme()): void {
  const html = document.documentElement
  if (themeOf(id).group === 'classic') {
    html.removeAttribute('data-ui-theme')
  } else {
    html.setAttribute('data-ui-theme', id)
  }
  html.classList.toggle('dark', isEffectiveDark(id))
}

export function getUiTheme(): UiThemeId {
  return readUiTheme()
}

export function setUiTheme(id: UiThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* ignore */
  }
  applyUiTheme(id)
}

/** Call once at startup: apply saved theme and listen for system changes in "system" classic mode. */
export function initTheme(): void {
  applyUiTheme()
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (readUiTheme() === 'system') applyUiTheme('system')
  })
}
