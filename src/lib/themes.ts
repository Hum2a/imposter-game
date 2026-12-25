/** Every theme, in menu order. `rate` tunes the game sounds: below 1 is lower, above 1 is brighter. */
export const THEMES = [
  { id: 'system', group: 'classic', label: 'system', dark: null },
  { id: 'light', group: 'classic', label: 'light', dark: false },
  { id: 'dark', group: 'classic', label: 'dark', dark: true },
  { id: 'contrast-light', group: 'contrast', label: 'contrastLight', dark: false },
  { id: 'contrast-dark', group: 'contrast', label: 'contrastDark', dark: true },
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

export const STORAGE_KEY = 'imposter-ui-theme'
export const LEGACY_STORAGE_KEY = 'imposter-theme-preference'

export const DARK = '(prefers-color-scheme: dark)'
export const CONTRAST = '(prefers-contrast: more)'

/** Runs in the page's head, before anything is painted, so no other theme flashes by. On the way to the game it lays an empty table (`dealing`). It must agree with `applyUiTheme`: tests/start.test.ts. */
export const START_SCRIPT = `(()=>{const d=${JSON.stringify(Object.fromEntries(THEMES.map((x) => [x.id, x.dark])))},h=document.documentElement,q=s=>matchMedia(s).matches;let i;try{i=localStorage.getItem('${STORAGE_KEY}')||localStorage.getItem('${LEGACY_STORAGE_KEY}')}catch{}if(!(i in d)||i==='system'){const s=q('${DARK}')?'dark':'light';i=q('${CONTRAST}')?'contrast-'+s:s}if(i!=='light'&&i!=='dark')h.setAttribute('data-ui-theme',i);h.classList.toggle('dark',d[i]);h.classList.toggle('dealing',location.pathname==='/play'||/[?&](frame_id|room)=/.test(location.search))})()`
