const files = import.meta.glob<string>('./art/*/*.webp', { eager: true, query: '?url', import: 'default' })

export const art = (name: string) => files[`./art/mariposa/${name}.webp`] ?? files['./art/mariposa/mascote.webp']
export const GLASS = files['./art/comum/copo.webp']
export const WEATHER = (mood: string) => files[`./art/clima/${mood}.webp`]
/** Pictures of the blocks. Until one is drawn, its block shows a line icon. */
export const BLOCK_ART = (id: string): string | undefined => files[`./art/blocos/${id}.webp`]
export const MEDS_PAIR = BLOCK_ART('meds-par')
export const hasArt = (name: string) => `./art/mariposa/${name}.webp` in files
export const MOON = BLOCK_ART('lua')
/** A fine line drawing of the sign, used as a mask so it takes the colour of the theme. */
export const SIGN_ART = (sign: string): string | undefined => files[`./art/signos/${sign.toLowerCase()}.webp`]
