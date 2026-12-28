export const THEMES = ['plum', 'light', 'blue'] as const
export type Theme = (typeof THEMES)[number]

const KEY = 'theme'
/** The same as --top in theme.css: the bar of the browser goes on with the page. */
const BAR: Record<Theme, string> = { plum: '#695661', light: '#f6e9f1', blue: '#594c6f' }

function show(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme])
}

export function currentTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    return THEMES.find((t) => t === saved) ?? 'plum'
  } catch {
    return 'plum'
  }
}

export function setTheme(theme: Theme): void {
  show(theme)
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // Private mode: the theme still applies until the app closes.
  }
}

show(currentTheme())
