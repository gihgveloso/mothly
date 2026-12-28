import { describe, expect, test } from 'vitest'
import { DAY, NEXT, day, ids, series, task } from '../test/make'
import { applyChanges } from './apply'
import { addDays } from './date'
import { applyToRange, backwards, daysInWords, daysOf, occursOn, placed, planDelete, planSave, writeFirst, type Item } from './series'

// 28 December 2026 is a Monday.
const on = (s: ReturnType<typeof series>, from: string, days: number) =>
  Array.from({ length: days }, (_, i) => addDays(from, i)).filter((d) => occursOn(s, d))

describe('occursOn', () => {
  test('weekly on Monday and Wednesday', () => {
    expect(on(series({ weekdays: [1, 3] }), DAY, 9)).toEqual([DAY, '2026-12-30', '2027-01-04'])
  })
  test('the 31st falls on the last day of a short month', () => {
    expect(on(series({ every: 'month', startsOn: '2026-12-31' }), '2026-12-01', 130)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'])
  })
  test('29 February falls on the 28th in other years', () => {
    const born = series({ every: 'year', startsOn: '2024-02-29' })
    expect(on(born, '2027-02-01', 40)).toEqual(['2027-02-28'])
    expect(on(born, '2028-02-01', 40)).toEqual(['2028-02-29'])
  })
  test('nothing before it starts or after it ends', () => {
    expect(on(series({ weekdays: [1, 2, 3, 4, 5, 6, 7], endsOn: NEXT }), addDays(DAY, -3), 10)).toEqual([DAY, NEXT])
  })
})

const empty = { tasks: [], series: [], skips: [], routines: [], routineSkips: [] }

test('daysOf shows what is written, and what repeats only where nothing took its place', () => {
  const pilates = series({ weekdays: [1, 2, 3, 4] })
  const moved = task({ id: 'x', date: NEXT, time: '10:00', seriesId: 's' })
  const days = daysOf({ ...empty, tasks: [task({ id: 'any' }), moved], series: [pilates], skips: [{ seriesId: 's', date: '2026-12-30' }] }, DAY, '2026-12-31', DAY)
  expect(days.map((d) => d.items.map((i) => [i.task.id, i.task.time, i.virtual]))).toEqual([
    [['s:2026-12-28', '09:00', true], ['any', null, false]],
    [['x', '10:00', false]],
    [],
    [['s:2026-12-31', '09:00', true]],
  ])
  expect(days[0].items[0].series).toBe(pilates)
})

test('routines show on the days ahead that they belong to, never on days that already began', () => {
  const meds = { id: 'r', title: 'Remédio', time: '08:00', durationMin: 5, kind: 'fixed' as const, weekdays: [1, 2, 3, 4, 5, 6, 7], anchor: null, remindMin: null }
  const gym = { ...meds, id: 'g', title: 'Gym', time: '18:00', weekdays: [2, 4] }
  const earlier = task({ id: 'x', date: '2026-12-30', title: 'Remédio', time: '07:00', routineId: 'r' })
  const days = daysOf({ ...empty, tasks: [earlier], routines: [meds, gym], routineSkips: [{ routineId: 'r', date: '2026-12-31' }] }, DAY, '2026-12-31', DAY)
  expect(days.map((d) => d.items.map((i) => `${i.task.title} ${i.task.time} ${i.virtual}`))).toEqual([
    [], ['Remédio 08:00 true', 'Gym 18:00 true'], ['Remédio 07:00 false'], ['Gym 18:00 true'],
  ])
  expect(days[1].items[0].task).toMatchObject({ id: `r:${NEXT}`, routineId: 'r', seriesId: null })
})

test('a change to something not written down yet writes it first', () => {
  const ahead = task({ id: `r:${NEXT}`, date: NEXT, routineId: 'r' })
  const later = { ...ahead, time: '09:00' }
  const { first, changes } = writeFirst([{ table: 'tasks', before: ahead, after: later }, { table: 'tasks', before: later, after: null }], ids())
  expect(first).toEqual([{ table: 'tasks', before: null, after: { ...ahead, id: 'new-1' } }])
  expect(changes).toMatchObject([{ before: { id: 'new-1' }, after: { id: 'new-1', time: '09:00' } }, { before: { id: 'new-1' }, after: null }])
  // On screen it takes the place of the one that was only planned.
  const shown = applyChanges({ ...day([ahead]), date: NEXT }, [...first, changes[0]])
  expect(shown.tasks).toMatchObject([{ id: 'new-1', time: '09:00' }])
})

test('changes show in the range at once', () => {
  const s = series()
  const written = task({ id: 'a', seriesId: 's' })
  const range = { ...empty, series: [s], tasks: [written] }
  const gone = applyToRange(range, [{ table: 'tasks', before: written, after: null }])
  expect(daysOf(gone, DAY, DAY, DAY)[0].items).toEqual([])
  const back = applyToRange(gone, [{ table: 'tasks', before: null, after: written }])
  expect(daysOf(back, DAY, DAY, DAY)[0].items).toHaveLength(1)
  expect(applyToRange(range, [{ table: 'series', before: s, after: { ...s, title: 'Yoga' } }]).series).toMatchObject([{ title: 'Yoga' }])
})

test('things at the same time sit side by side', () => {
  const item = (id: string, time: string | null, durationMin = 60): Item => ({ task: task({ id, time, durationMin }), virtual: false, series: null })
  const spots = placed([item('a', '09:00', 120), item('b', '09:30'), item('c', '10:30'), item('d', '12:00'), item('e', null), item('f', '23:50')])
  expect(spots.map((p) => [p.item.task.id, p.lane, p.lanes])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 1, 2], ['d', 0, 1], ['f', 0, 1]])
  expect(spots[4].to).toBe(1440)
})

test('days in words', () => {
  expect([[1, 2, 3, 4, 5, 6, 7], [5, 1, 2, 3, 4], [6, 7], [2, 4, 5], [3]].map(daysInWords)).toEqual([
    'Every day', 'Weekdays', 'Weekends', 'Tue, Thu and Fri', 'Wed',
  ])
})

describe('planSave and planDelete', () => {
  const s = series({ startsOn: '2026-12-21' })
  const virtual: Item = { task: task({ id: 's:x', title: 'Pilates', time: '09:00', durationMin: 60, life: 'sport', seriesId: 's' }), virtual: true, series: s }
  const base = { today: DAY, newId: ids(), known: [] }

  test('a new weekly task is a series, and joins today at once', () => {
    const after = task({ id: 'n', title: 'French', time: '19:00', life: 'study' })
    const { changes } = planSave({ ...base, newId: ids(), item: null, after, repeat: { every: 'week', weekdays: [1], endsOn: null, birthday: false } })
    expect(changes).toMatchObject([
      { table: 'series', before: null, after: { id: 'new-1', title: 'French', startsOn: DAY, weekdays: [1], life: 'study' } },
      { table: 'tasks', before: null, after: { id: 'n', seriesId: 'new-1' } },
    ])
    const later = planSave({ ...base, item: null, after: { ...after, date: NEXT }, repeat: { every: 'week', weekdays: [2], endsOn: null, birthday: false } })
    expect(later.changes.map((c) => c.table)).toEqual(['series'])
  })

  test('changing only one writes it down and leaves the series', () => {
    const { changes, undo } = planSave({ ...base, newId: ids(), item: virtual, after: { ...virtual.task, time: '11:00' }, repeat: null, scope: 'one' })
    expect(changes).toMatchObject([
      { table: 'tasks', before: null, after: { id: 'new-1', time: '09:00', seriesId: 's' } },
      { table: 'tasks', before: { id: 'new-1', time: '09:00' }, after: { id: 'new-1', time: '11:00', seriesId: 's' } },
    ])
    // Undo goes back to the planned time; the written copy may stay.
    expect(undo).toMatchObject([{ before: { time: '11:00' }, after: { time: '09:00' } }])
  })

  test('a routine changed ahead stays a routine, and moved to another day it is on its own', () => {
    const item: Item = { task: task({ id: `r:${NEXT}`, date: NEXT, routineId: 'r' }), virtual: true, series: null }
    const later = planSave({ ...base, newId: ids(), item, after: { ...item.task, time: '09:00' }, repeat: null })
    expect(later.changes).toMatchObject([{ before: null, after: { id: 'new-1', time: null, routineId: 'r' } }, { after: { time: '09:00', routineId: 'r' } }])
    const moved = planSave({ ...base, item, after: { ...item.task, date: DAY }, repeat: null })
    expect(moved.changes[1].after).toMatchObject({ date: DAY, routineId: null })
  })

  test('one moved to another day no longer belongs to the series', () => {
    const { changes } = planSave({ ...base, item: virtual, after: { ...virtual.task, date: NEXT }, repeat: null, scope: 'one' })
    expect(changes[1].after).toMatchObject({ date: NEXT, seriesId: null })
  })

  test('this and the next ones: the old series ends the day before', () => {
    const { changes } = planSave({
      ...base, today: '2026-12-27', newId: ids(), item: virtual, after: { ...virtual.task, time: '11:00' }, scope: 'next',
      repeat: { every: 'week', weekdays: [1], endsOn: null, birthday: false },
    })
    expect(changes).toMatchObject([
      { table: 'series', before: s, after: { id: 's', endsOn: '2026-12-27', time: '09:00' } },
      { table: 'series', before: null, after: { id: 'new-1', startsOn: DAY, time: '11:00' } },
    ])
    expect(changes).toHaveLength(2)
  })

  test('from its first day on, the series itself changes, along with what was already written', () => {
    const first = series()
    const real = task({ id: 'r', title: 'Pilates', time: '09:00', seriesId: 's' })
    const { changes } = planSave({
      ...base, item: { task: real, virtual: false, series: first }, after: { ...real, title: 'Yoga' }, scope: 'next',
      repeat: { every: 'week', weekdays: [1], endsOn: null, birthday: false },
    })
    expect(changes).toMatchObject([
      { table: 'series', before: first, after: { id: 's', title: 'Yoga', startsOn: DAY } },
      { table: 'tasks', before: real, after: { title: 'Yoga', seriesId: 's' } },
    ])
  })

  test('no longer repeating keeps this one alone', () => {
    const { changes } = planSave({ ...base, newId: ids(), item: virtual, after: virtual.task, repeat: null, scope: 'next' })
    expect(changes).toMatchObject([
      { table: 'series', after: { endsOn: '2026-12-27' } },
      { table: 'tasks', before: null, after: { id: 'new-1', seriesId: null } },
    ])
  })

  test('deleting only one, or this and the next ones', () => {
    const one = planDelete({ ...base, newId: ids(), item: virtual, scope: 'one' })
    expect(one.changes).toMatchObject([{ before: null, after: { id: 'new-1' } }, { before: { id: 'new-1' }, after: null }])
    expect(one.undo).toMatchObject([{ before: null, after: { id: 'new-1', seriesId: 's' } }])

    const ahead = task({ id: 'ahead', date: '2027-01-04', seriesId: 's' })
    const done = task({ id: 'done', date: '2027-01-11', seriesId: 's', done: true })
    const next = planDelete({ ...base, item: virtual, scope: 'next', known: [ahead, done] })
    expect(next.changes).toMatchObject([{ table: 'tasks', before: ahead, after: null }, { table: 'series', after: { endsOn: '2026-12-27' } }])
    const all = planDelete({ ...base, item: { ...virtual, series: series() }, scope: 'next' })
    expect(all.changes).toEqual([{ table: 'series', before: series(), after: null }])
  })

  test('backwards undoes the last thing first', () => {
    const a = task({ id: 'a' })
    expect(backwards([{ table: 'series', before: null, after: s }, { table: 'tasks', before: null, after: a }])).toEqual([
      { table: 'tasks', before: a, after: null }, { table: 'series', before: s, after: null },
    ])
  })
})
