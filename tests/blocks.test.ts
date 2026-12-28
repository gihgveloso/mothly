// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, test, vi } from 'vitest'
import { DEFAULTS } from '../src/core/blocks'
import { ALL_DAYS, noExtras, type Extras } from '../src/core/types'
import { DAY, NEXT } from '../src/test/make'
import { A, actAs, openDb } from './helpers/db'

const local = vi.hoisted(() => ({}) as { db: PGlite })
vi.mock('../src/data/supabase', async () => {
  const { fakeSupabase } = await import('./helpers/fakeSupabase')
  return { supabase: fakeSupabase(() => local.db) }
})
import * as blocks from '../src/data/blocks'
import { loadDay, saveChanges, saveRoutines } from '../src/data/day'

beforeAll(async () => {
  local.db = await openDb()
  await actAs(local.db, A)
}, 30_000)

test('the page keeps its choices', async () => {
  expect(await blocks.loadSettings()).toEqual(DEFAULTS)
  await blocks.saveSettings({ ...DEFAULTS, hidden: ['cycle'], name: 'Gi' })
  await blocks.saveSettings({ ...DEFAULTS, hidden: ['cycle', 'stars'], name: 'Gi' })
  expect(await blocks.loadSettings()).toEqual({ ...DEFAULTS, hidden: ['cycle', 'stars'], name: 'Gi' })
})

test('steps, pages and the quest belong to a day', async () => {
  const save = (before: Extras, after: Extras) => saveChanges([{ table: 'day_extras', before, after }])
  const today = { ...noExtras(DAY), steps: 1000 }
  await save(noExtras(DAY), today)
  await save(today, { ...today, steps: 2000, pages: 12, quest: 3, questDone: true })
  await save(noExtras(NEXT), { ...noExtras(NEXT), workout: true })
  expect(await blocks.loadExtras(DAY, DAY)).toEqual([{ date: DAY, steps: 2000, pages: 12, workout: false, quest: 3, questDone: true }])
  expect(await blocks.loadExtras(DAY, NEXT)).toHaveLength(2)
})

test('goals and list items are saved, changed and removed', async () => {
  const goal = { id: crypto.randomUUID(), title: 'Correr 10 km', why: 'Me sentir forte', ifText: '', thenText: '' }
  await blocks.saveGoal(goal)
  await blocks.saveGoal({ ...goal, ifText: 'chover' })
  expect(await blocks.loadGoals()).toEqual([{ ...goal, ifText: 'chover' }])
  await blocks.removeGoal(goal.id)
  expect(await blocks.loadGoals()).toEqual([])

  const eggs = { id: crypto.randomUUID(), list: 'Groceries', title: 'Ovos', done: false }
  await blocks.saveItem(eggs)
  await blocks.saveItem({ ...eggs, done: true })
  expect(await blocks.loadItems()).toEqual([{ ...eggs, done: true }])
  await blocks.removeItem(eggs.id)
  expect(await blocks.loadItems()).toEqual([])
})

test('a glance at the week, and looking at another day does not start it', async () => {
  await saveRoutines([{ id: crypto.randomUUID(), title: 'Remédios', time: '08:00', durationMin: 5, kind: 'fixed', weekdays: ALL_DAYS }], [])
  const today = await loadDay(DAY)
  await saveChanges([{ table: 'day_logs', before: today.log, after: { ...today.log, waterGlasses: 3 } }])
  expect(await loadDay(NEXT, false)).toEqual({ date: NEXT, tasks: [], log: { date: NEXT, waterGlasses: 0, sleepMin: null, mood: null, minimum: false }, extras: { ...noExtras(NEXT), workout: true } })
  expect(await blocks.loadGlances(DAY, NEXT)).toEqual([{ date: DAY, water: 3, sleep: null, mood: null, tasks: 1, open: 1 }])
  expect((await loadDay(NEXT)).tasks).toHaveLength(1)
})
