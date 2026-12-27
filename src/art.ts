const files = import.meta.glob<string>('./art/*/*.webp', { eager: true, query: '?url', import: 'default' })

export type Mascot = 'nuvem' | 'mariposa'
/** Two candidates while Giovanna decides. Set VITE_MASCOT in .env.local to try the other one. */
const MASCOT: Mascot = import.meta.env.VITE_MASCOT === 'mariposa' ? 'mariposa' : 'nuvem'

export const artFor = (mascot: Mascot, name: string) =>
  files[`./art/${mascot}/${name}.webp`] ?? files[`./art/${mascot}/mascote.webp`]
export const art = (name: string) => artFor(MASCOT, name)
export const GLASS = files['./art/comum/copo.webp']
