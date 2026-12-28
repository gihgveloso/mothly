export const THEMES = ['plum', 'light', 'blue'] as const
export type Theme = (typeof THEMES)[number]

const KEY = 'theme'
const BAR: Record<Theme, string> = { plum: '#151117', light: '#e9e4f0', blue: '#0d1424' }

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
