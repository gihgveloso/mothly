import { expect, test } from 'vitest'
import { at, day, ids, task, DAY, NEXT } from '../test/make'
import { applyChanges } from './apply'
import { needsTime, planDay, planSentence } from './plan'

const state = day([
  task({ id: 'meds', title: 'Remédio', time: '20:00', kind: 'fixed', durationMin: 5 }),
  task({ id: 'read', title: 'Ler', durationMin: 30 }),
  task({ id: 'gym', title: 'Gym', time: '07:00', durationMin: 60 }),
  task({ id: 'lunch', title: 'Almoço', time: '12:00', done: true }),
])
const times = (actions: Parameters<typeof planDay>[1], now = '14:00', s = state) =>
  Object.fromEntries(applyChanges(s, planDay(s, actions, at(now), ids())).tasks.map((t) => [t.id, t.time]))
const move = (taskId: string, time: string, date = DAY) => ({ type: 'move_task' as const, taskId, date, time })

test('names what needs a time', () => {
  expect(needsTime(state, at('14:00')).map((t) => t.id)).toEqual(['gym', 'read'])
  expect(planSentence(state, at('14:00'))).toContain('Gym (60 min), Ler (30 min)')
})

test('what the AI forgot finds a free place, and its good choices stay', () => {
  expect(times([move('read', '16:00')])).toEqual({ meds: '20:00', read: '16:00', gym: '14:00', lunch: '12:00' })
})

test('a plan that overlaps, goes back in time or touches what stays put is corrected', () => {
  expect(times([move('gym', '19:30'), move('read', '09:00'), move('meds', '21:00')])).toEqual({ meds: '20:00', gym: '14:30', read: '14:00', lunch: '12:00' })
  expect(times([move('gym', '18:00', NEXT)]).gym).toBe('14:00')
})

test('without any answer the day is still planned, rounded to a quarter of an hour', () => {
  expect(times([], '14:07')).toEqual({ meds: '20:00', gym: '14:15', read: '15:15', lunch: '12:00' })
})

test('keeps the window of a task, and leaves alone what no longer fits', () => {
  const tight = day([task({ id: 'a', durationMin: 60, windowStart: '18:00', windowEnd: '20:00' }), task({ id: 'b', durationMin: 120 })])
  expect(times([], '14:00', tight).a).toBe('18:00')
  expect(times([], '21:30', tight)).toEqual({ a: null, b: null })
})
