import { expect, test } from 'vitest'
import { DEFAULTS, arrange, cycleDay, level, moonOf, pick, readSettings, sleptBetween, weekOf } from './blocks'

test('the week goes from Monday to Sunday, across a month', () => {
  expect(weekOf('2026-12-27')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])
  expect(weekOf('2026-12-28')[6]).toBe('2027-01-03')
})

test('settings from an older version keep the choices and gain the new blocks', () => {
  const s = readSettings({ order: ['water', 'gone', 'sleep'], hidden: ['sleep'], stepGoal: 'x', name: 'Gi' })
  expect(s.order.slice(0, 2)).toEqual(['water', 'sleep'])
  expect([...s.order].sort()).toEqual([...DEFAULTS.order].sort())
  expect(s).toMatchObject({ hidden: ['sleep'], stepGoal: 10000, name: 'Gi' })
  expect(readSettings(null)).toEqual(DEFAULTS)
})

test('blocks fill the shortest column and none is lost', () => {
  const columns = arrange(DEFAULTS.order, 3)
  expect(columns).toHaveLength(3)
  expect(columns.flat().sort()).toEqual([...DEFAULTS.order].sort())
  expect(columns.map((c) => c[0])).toEqual(DEFAULTS.order.slice(0, 3))
  expect(arrange(DEFAULTS.order, 1)).toEqual([DEFAULTS.order])
})

test('the level speaks of the days that were logged, and stays quiet without them', () => {
  expect(level([], 8)).toBeNull()
  expect(level([1, 2], 8)).toBe('Warming up')
  expect(level([5, 6], 8)).toBe('Finding your rhythm')
  expect(level([8, 9], 8)).toBe('Going steady')
})

test('sleep crosses midnight', () => {
  expect(sleptBetween('23:15', '07:00')).toBe(465)
  expect(sleptBetween('01:00', '08:30')).toBe(450)
})

test('the cycle day starts at 1 and goes around', () => {
  expect(cycleDay('2026-12-20', 28, '2026-12-20')).toBe(1)
  expect(cycleDay('2026-12-20', 28, '2026-12-27')).toBe(8)
  expect(cycleDay('2026-12-01', 28, '2026-12-29')).toBe(1)
  expect(cycleDay('2026-12-30', 28, '2026-12-27')).toBeNull()
})

test('the same day always picks the same thing', () => {
  expect(pick('2026-12-27', 30)).toBe(pick('2026-12-27', 30))
  const seen = new Set(Array.from({ length: 28 }, (_, i) => pick(`2027-01-${String(i + 1).padStart(2, '0')}`, 30)))
  expect(seen.size).toBeGreaterThan(12)
})

test('the moon is new during the period, full in the middle, and wanes to the end', () => {
  const cycle = { start: '2026-12-01', length: 28, period: 5 }
  expect(moonOf(1, cycle)).toMatchObject({ name: 'New moon', lit: 0 })
  expect(moonOf(5, cycle).name).toBe('New moon')
  expect(moonOf(9, cycle)).toMatchObject({ name: 'Waxing moon', waxing: true })
  expect(moonOf(15, cycle)).toMatchObject({ name: 'Full moon', lit: 1 })
  const waning = moonOf(20, cycle)
  expect(waning).toMatchObject({ name: 'Waning moon', waxing: false })
  expect(waning.lit).toBeGreaterThan(0.5)
  expect(moonOf(28, cycle).lit).toBeLessThan(0.1)
})
