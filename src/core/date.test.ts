import { expect, test } from 'vitest'
import { addDays, localDate, localTime, toMinutes, toTime } from './date'

test('localDate at 23:30 in America/Sao_Paulo', () => {
  const lateNight = new Date('2026-12-29T02:30:00Z')
  expect(lateNight.getTimezoneOffset()).toBe(180) // the suite runs in São Paulo time
  expect(localDate(lateNight)).toBe('2026-12-28')
  expect(localTime(lateNight)).toBe('23:30')
})

test('addDays crosses the year', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
})

test('times convert both ways', () => {
  expect(toMinutes('18:05')).toBe(1085)
  expect(toTime(545)).toBe('09:05')
})
