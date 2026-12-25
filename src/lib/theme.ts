import { CONTRAST, DARK, LEGACY_STORAGE_KEY, STORAGE_KEY, THEMES, type UiThemeId } from './themes.ts'

export { THEMES, type UiThemeId }

const themeOf = (id: UiThemeId) => THEMES.find((theme) => theme.id === id)!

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

/** "System" follows the device, and Discord's own window: light or dark, and more contrast if it asks for that. */
function shown(id: UiThemeId): UiThemeId {
  if (id !== 'system') return id
  const shade = window.matchMedia(DARK).matches ? 'dark' : 'light'
  return window.matchMedia(CONTRAST).matches ? `contrast-${shade}` : shade
}

/** How fast to play the game sounds, so each table has its own voice. */
export function themeSoundRate(id: UiThemeId = readUiTheme()): number {
  const theme = themeOf(id)
  return 'rate' in theme ? theme.rate : 1
}

/** Apply `data-ui-theme`, `dark` class, and default-token reset for classic modes. */
export function applyUiTheme(chosen: UiThemeId = readUiTheme()): void {
  const html = document.documentElement
  const id = shown(chosen)
  if (themeOf(id).group === 'classic') {
    html.removeAttribute('data-ui-theme')
  } else {
    html.setAttribute('data-ui-theme', id)
  }
  html.classList.toggle('dark', themeOf(id).dark === true)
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
  for (const query of [DARK, CONTRAST]) window.matchMedia(query).addEventListener('change', () => applyUiTheme())
}
