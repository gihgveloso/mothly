import { parseDate } from './date'
import type { Mood } from './types'

export const MOOD_NAMES: Record<Mood, string> = {
  stormy: 'Stormy',
  rainy: 'Rainy',
  cloudy: 'Cloudy',
  partly: 'Partly sunny',
  sunny: 'Sunny',
}

export const weekday = (date: string) => parseDate(date).toLocaleDateString('en-GB', { weekday: 'long' })
export const dayAndMonth = (date: string) => parseDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ')
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
