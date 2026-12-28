import { art } from './art'

/** Kept here so the browser doesn't let them go. */
const scenes: HTMLImageElement[] = []

/** These only appear later, maybe with no connection: fetch them while there is one. */
export function loadScenes() {
  for (const name of ['dia-vazio', 'minimum', 'sem-conexao']) {
    const img = new Image()
    img.src = art(name)
    scenes.push(img)
  }
}

/** No broken-picture frame anywhere. These events don't bubble, so they are caught on the way down. */
export function hideBroken() {
  const show = (visibility: string) => (e: Event) => {
    if (e.target instanceof HTMLImageElement) e.target.style.visibility = visibility
  }
  document.addEventListener('error', show('hidden'), true)
  document.addEventListener('load', show(''), true)
}
