import { describe, expect, test } from 'vitest'
import { DAY, NEXT, at, day, book, extras, ids, task } from '../test/make'
import { applyActions, applyChanges, undoChanges } from './apply'
import { landed } from './landed'
import type { Action, DayState } from './types'

const run = (state: DayState, ...actions: Action[]) => {
  const result = applyActions(state, actions, at('09:00'), ids())
  return { ...result, state: applyChanges(state, result.changes) }
}

describe('applyActions', () => {
  test('three actions from the main sentence', () => {
    const start = day([task({ id: 'meds', title: 'Remédios', time: '08:00' }), task({ id: 'gym', time: '07:00' })])
    const { state, skipped } = run(
      start,
      { type: 'complete_task', taskId: 'meds' },
      { type: 'add_water', glasses: 2 },
      { type: 'move_task', taskId: 'gym', date: DAY, time: '18:00' },
    )
    expect(skipped).toEqual([])
    expect(state.tasks.find((t) => t.id === 'meds')?.done).toBe(true)
    expect(state.tasks.find((t) => t.id === 'gym')?.time).toBe('18:00')
    expect(state.log.waterGlasses).toBe(2)
  })

  test('something done that was not in the plan is added already done', () => {
    const { state } = run(day(), {
      type: 'add_task', title: ' Remédios ', date: DAY, time: null, durationMin: 5, kind: 'flexible', done: true,
    })
    expect(state.tasks).toEqual([task({ id: 'new-1', title: 'Remédios', durationMin: 5, done: true })])
  })

  test('unknown taskId goes to skipped', () => {
    const action: Action = { type: 'complete_task', taskId: 'ghost' }
    expect(run(day(), action)).toMatchObject({ changes: [], skipped: [action] })
  })

  test('a task ticked by mistake can be unticked', () => {
    const { state } = run(day([task({ id: 'a', done: true })]), { type: 'uncomplete_task', taskId: 'a' })
    expect(state.tasks[0].done).toBe(false)
  })

  test('water never below 0', () => {
    expect(run(day([], { waterGlasses: 1 }), { type: 'add_water', glasses: -3 }).state.log.waterGlasses).toBe(0)
  })

  test('pages add up, and never go below 0', () => {
    expect(run(day([], {}, { pages: 12 }), { type: 'add_pages', pages: 20 }).state.extras.pages).toBe(32)
    expect(run(day([], {}, { pages: 12 }), { type: 'add_pages', pages: -20 }).state.extras.pages).toBe(0)
  })

  test('steps are the total of the day, and the rest of the blocks stays', () => {
    const { state } = run(day([], {}, { steps: 3000, workout: true }), { type: 'log_steps', steps: 5000 })
    expect(state.extras).toEqual(extras({ steps: 5000, workout: true }))
  })

  test('an item for a list does not touch the day', () => {
    const start = day()
    const { state, changes } = run(start, { type: 'add_item', list: 'Groceries', title: ' Leite ' })
    expect(state).toEqual(start)
    expect(changes).toEqual([{ table: 'list_items', before: null, after: { id: 'new-1', list: 'Groceries', title: 'Leite', done: false, details: '', updatedAt: '' } }])
  })

  test('something said to repeat becomes a series, and joins today when today is one of its days', () => {
    const say = (weekdays: number[]) => run(day(), {
      type: 'add_task', title: 'Pilates', date: DAY, time: '19:00', durationMin: 60, kind: 'flexible', life: 'sport', repeat: { every: 'week', weekdays },
    })
    const { state, changes } = say([1, 4])
    expect(changes[0]).toMatchObject({ table: 'series', after: { title: 'Pilates', weekdays: [1, 4], life: 'sport' } })
    expect(state.tasks).toMatchObject([{ title: 'Pilates', time: '19:00', life: 'sport' }])
    expect(landed(changes, DAY)).toEqual([{ what: 'Pilates', where: 'Every Mon and Thu at 19:00' }])
    expect(say([2]).state.tasks).toEqual([])
  })

  test('sleep and mood can be corrected', () => {
    const { state } = run(
      day([], { sleepMin: 300, mood: 'rainy' }),
      { type: 'log_sleep', minutes: 450 },
      { type: 'set_mood', mood: 'sunny' },
    )
    expect(state.log).toMatchObject({ sleepMin: 450, mood: 'sunny' })
  })

  test('a task moved to another day leaves this one but stays in changes', () => {
    const { state, changes } = run(day([task({ id: 'a', routineId: 'r' })]), {
      type: 'move_task', taskId: 'a', date: NEXT, time: '10:00',
    })
    expect(state.tasks).toEqual([])
    // No longer the routine's copy: tomorrow gets its own.
    expect(changes[0].after).toMatchObject({ date: NEXT, time: '10:00', routineId: null })
  })
})

describe('undoChanges', () => {
  const undo = (state: DayState, changes: Parameters<typeof undoChanges>[1]) =>
    applyChanges(state, undoChanges(state, changes))

  test('undo restores original', () => {
    const start = day([task({ id: 'a' }), task({ id: 'b' })], { waterGlasses: 3 })
    const { state, changes } = run(
      start,
      { type: 'complete_task', taskId: 'a' },
      { type: 'move_task', taskId: 'a', date: DAY, time: '18:00' },
      { type: 'move_task', taskId: 'b', date: NEXT, time: null },
      { type: 'add_water', glasses: 2 },
      { type: 'add_task', title: 'New', date: DAY, time: null, durationMin: 10, kind: 'flexible' },
    )
    const back = undo(state, changes)
    expect(back.log).toEqual(start.log)
    expect([...back.tasks].sort((x, y) => x.id.localeCompare(y.id))).toEqual(start.tasks)
  })

  test('undo brings back a deleted task', () => {
    const a = task({ id: 'a' })
    expect(undo(day(), [{ table: 'tasks', before: a, after: null }]).tasks).toEqual([a])
  })

  test('undo keeps a later manual edit', () => {
    const { state, changes } = run(day([task({ id: 'a' })]), { type: 'complete_task', taskId: 'a' })
    const edited = { ...state, tasks: [{ ...state.tasks[0], title: 'Renamed' }] }
    expect(undoChanges(edited, changes)).toEqual([])
  })

  test('undo of water keeps glasses added since and does not touch the mood', () => {
    const { state, changes } = run(day([], { waterGlasses: 1 }), { type: 'add_water', glasses: 2 })
    const later = run(state, { type: 'add_water', glasses: 1 }, { type: 'set_mood', mood: 'sunny' }).state
    expect(undo(later, changes).log).toMatchObject({ waterGlasses: 2, mood: 'sunny' })
  })

  test('undo takes back only those pages, and leaves the steps logged since', () => {
    const { state, changes } = run(day(), { type: 'add_pages', pages: 20 })
    const later = run(state, { type: 'add_pages', pages: 5 }, { type: 'log_steps', steps: 900 }).state
    expect(undo(later, changes).extras).toEqual(extras({ pages: 5, steps: 900 }))
  })

  test('undo removes the list item', () => {
    const { state, changes } = run(day(), { type: 'add_item', list: 'Ideas', title: 'Reel' })
    expect(undoChanges(state, changes)).toEqual([{ table: 'list_items', before: changes[0].after, after: null }])
  })

  test('undo of a mood keeps a newer mood', () => {
    const { state, changes } = run(day(), { type: 'set_mood', mood: 'rainy' })
    const later = run(state, { type: 'set_mood', mood: 'sunny' }).state
    expect(undoChanges(later, changes)).toEqual([])
  })
})

describe('books', () => {
  const read = (books = [book()], ...actions: Action[]) => applyActions(day(), actions, at('09:00'), ids(), books).changes
  const turned = (changes: ReturnType<typeof read>) => changes.flatMap((c) => (c.table === 'books' ? [[c.after.id, c.after.page]] : []))

  test('20 pages move the only open book, and the day', () => {
    const changes = read([book(), book({ id: 'x', shelf: 'want', page: 0 })], { type: 'add_pages', pages: 20 }, { type: 'add_pages', pages: 5 })
    expect(applyChanges(day(), changes).extras.pages).toBe(25)
    expect(turned(changes)).toEqual([['b', 60], ['b', 65]])
    expect(landed(changes, DAY)).toContainEqual({ what: 'Duna', where: 'Page 60 of 300' })
  })
  test('with two open books or none, only the one named moves', () => {
    const two = [book(), book({ id: 'x', page: 0 })]
    expect(turned(read(two, { type: 'add_pages', pages: 20 }))).toEqual([])
    expect(turned(read(two, { type: 'add_pages', pages: 20, bookId: 'x' }))).toEqual([['x', 20]])
    expect(turned(read([book()], { type: 'add_pages', pages: 20, bookId: null }))).toEqual([])
    expect(applyChanges(day(), read([], { type: 'add_pages', pages: 20 })).extras.pages).toBe(20)
  })
  test('reaching a page counts the difference, and stops at the last one', () => {
    const changes = read([book()], { type: 'reach_page', page: 80, bookId: 'b' })
    expect(applyChanges(day(), changes).extras.pages).toBe(40)
    const end = read([book({ page: 290 })], { type: 'reach_page', page: 999, bookId: 'b' })
    expect(turned(end)).toEqual([['b', 300]])
    expect(applyChanges(day(), end).extras.pages).toBe(10)
  })
  test('undo brings the book back too', () => {
    const changes = read([book()], { type: 'add_pages', pages: 20 })
    const back = undoChanges(applyChanges(day(), changes), changes)
    expect(back).toContainEqual({ table: 'books', before: book({ page: 60 }), after: book() })
  })
})
