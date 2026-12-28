const files = import.meta.glob<string>('./art/*/*.webp', { eager: true, query: '?url', import: 'default' })

export const art = (name: string) => files[`./art/mariposa/${name}.webp`] ?? files['./art/mariposa/mascote.webp']
export const GLASS = files['./art/comum/copo.webp']
export const WEATHER = (mood: string) => files[`./art/clima/${mood}.webp`]
