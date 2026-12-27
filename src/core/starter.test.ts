import { expect, test } from 'vitest'
import { FOCUS_AREAS, starterRoutines } from './starter'

test('suggests one routine per chosen area, starting from the hour the day starts', () => {
  const routines = starterRoutines(['health', 'study'], '06:30')
  expect(routines.map((r) => [r.title, r.time])).toEqual([
    ['Take my meds', '07:00'],
    ['Study block', '09:30'],
  ])
})

test('a late start never goes past midnight, and no focus means no suggestions', () => {
  const all = starterRoutines(FOCUS_AREAS.map((a) => a.id), '20:00')
  expect(all).toHaveLength(FOCUS_AREAS.length)
  for (const r of all) expect(r.time).toMatch(/^([01]\d|2[0-3]):[0-5]\d$/)
  expect(starterRoutines([], '07:00')).toEqual([])
})
