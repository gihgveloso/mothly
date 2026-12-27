const two = (n: number) => String(n).padStart(2, '0')

/** The day on the device clock. toISOString() would give the UTC day, wrong after 21:00 in São Paulo. */
export const localDate = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`

export const localTime = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`

/** Noon avoids any clock change at midnight. */
export const parseDate = (date: string) => new Date(`${date}T12:00:00`)

export function addDays(date: string, days: number): string {
  const d = parseDate(date)
  d.setDate(d.getDate() + days)
  return localDate(d)
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export const toTime = (minutes: number) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
