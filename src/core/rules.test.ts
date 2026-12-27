import { describe, expect, test } from 'vitest'
import { DAY, NEXT, at, day, ids, task } from '../test/make'
import { applyActions, applyChanges, undoChanges } from './apply'
import { dayScore, minimumDay, shiftDay } from './rules'
import type { DayState } from './types'

const times = (state: DayState) => Object.fromEntries(state.tasks.map((t) => [t.id, t.time]))
const shifted = (state: DayState, delay: number, now: string) => applyChanges(state, shiftDay(state, delay, at(now)))

describe('shiftDay', () => {
  test('shift 30 keeps the dentist', () => {
    const start = day([
      task({ id: 'dentist', time: '15:00', durationMin: 60, kind: 'fixed' }),
      task({ id: 'read', time: '10:00' }),
      task({ id: 'done', time: '10:00', done: true }),
      task({ id: 'anytime' }),
    ])
    expect(times(shifted(start, 30, '09:00'))).toEqual({ dentist: '15:00', read: '10:30', done: '10:00', anytime: null })
  })

  test('shift pushes past a fixed block', () => {
    const start = day([
      task({ id: 'dentist', time: '15:00', durationMin: 60, kind: 'fixed' }),
      task({ id: 'gym', time: '14:15', durationMin: 45 }),
      task({ id: 'read', time: '15:10', durationMin: 20 }),
    ])
    expect(times(shifted(start, 30, '09:00'))).toEqual({ dentist: '15:00', gym: '16:00', read: '16:45' })
  })

  test('never lands in the past', () => {
    expect(times(shifted(day([task({ id: 'a', time: '08:00' })]), 15, '11:00'))).toEqual({ a: '11:00' })
  })

  test('overflow goes to tomorrow', () => {
    const start = day([
      task({ id: 'late', time: '23:20', durationMin: 30 }),
      task({ id: 'window', time: '10:00', durationMin: 30, windowEnd: '11:00' }),
    ])
    const changes = shiftDay(start, 60, at('09:00'))
    expect(applyChanges(start, changes).tasks).toEqual([])
    expect(changes.map((c) => c.after)).toMatchObject([
      { id: 'window', date: NEXT, time: '10:00' },
      { id: 'late', date: NEXT, time: '23:20' },
    ])
  })

  test('a daily routine that does not fit only leaves today', () => {
    const start = day([task({ id: 'r', time: '23:30', routineId: 'routine' })])
    expect(shiftDay(start, 60, at('09:00'))).toEqual([{ table: 'tasks', before: start.tasks[0], after: null }])
  })
})

describe('minimumDay', () => {
  const full = day([
    task({ id: 'fixed', kind: 'fixed', durationMin: 120, time: '15:00' }),
    task({ id: 'done', done: true, durationMin: 90 }),
    task({ id: 'ten', durationMin: 10 }),
    task({ id: 'long', durationMin: 60 }),
    task({ id: 'late', durationMin: 20, time: '20:00' }),
    task({ id: 'early', durationMin: 20, time: '09:00' }),
    task({ id: 'untimed', durationMin: 20 }),
    task({ id: 'routine', durationMin: 45, routineId: 'r' }),
  ])

  test('minimum keeps fixed + 3 shortest', () => {
    const changes = minimumDay(full, at('09:00'))
    const after = applyChanges(full, changes)
    expect(after.tasks.map((t) => t.id).sort()).toEqual(['done', 'early', 'fixed', 'late', 'ten'])
    expect(after.log.minimum).toBe(true)
    const left = changes.flatMap((c) => (c.table === 'tasks' ? [[c.before?.id, c.after?.date ?? null]] : []))
    expect(left).toEqual([['untimed', NEXT], ['routine', null], ['long', NEXT]])
  })

  test('minimum twice changes nothing', () => {
    const once = applyChanges(full, minimumDay(full, at('09:00')))
    expect(minimumDay(once, at('09:00'))).toEqual([])
  })

  test('both work as actions, and undo brings the day back', () => {
    const { changes, skipped } = applyActions(full, [{ type: 'shift_day', delayMin: 15 }, { type: 'minimum_day' }], at('08:00'), ids())
    expect(skipped).toEqual([])
    const after = applyChanges(full, changes)
    expect(after.tasks.find((t) => t.id === 'early')?.time).toBe('09:15')
    const back = applyChanges(after, undoChanges(after, changes))
    const byId = (s: DayState) => [...s.tasks].sort((a, b) => a.id.localeCompare(b.id))
    expect(byId(back)).toEqual(byId(full))
    expect(back.log).toEqual(full.log)
  })
})

describe('dayScore', () => {
  test('score with no tasks is between 0 and 30', () => {
    expect(dayScore(day(), 8)).toBe(0)
    expect(dayScore(day([], { waterGlasses: 20, sleepMin: 420 }), 8)).toBe(30)
  })

  test('adds tasks, water and sleep', () => {
    const state = day([task({ id: 'a', done: true }), task({ id: 'b' })], { waterGlasses: 4, sleepMin: 1 })
    expect(dayScore(state, 8)).toBe(55)
    expect(state.date).toBe(DAY)
  })
})
