// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, test, vi } from 'vitest'
import { DEFAULTS } from '../src/core/blocks'
import { ALL_DAYS, noExtras, type Extras } from '../src/core/types'
import { DAY, NEXT, book, goal, item, task } from '../src/test/make'
import { A, actAs, openDb } from './helpers/db'

const local = vi.hoisted(() => ({}) as { db: PGlite })
vi.mock('../src/data/supabase', async () => {
  const { fakeSupabase } = await import('./helpers/fakeSupabase')
  return { supabase: fakeSupabase(() => local.db) }
})
import * as blocks from '../src/data/blocks'
import * as books from '../src/data/books'
import { disconnect, loadConnection, saveCode } from '../src/data/steps'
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

test('goals are saved, changed and removed, and their steps counted', async () => {
  const one = goal({ id: crypto.randomUUID(), title: 'Correr 10 km', why: 'Me sentir forte' })
  await blocks.saveGoal(one)
  const next = { ...one, ifText: 'chover', step: 'Calçar o tênis', doneOn: DAY }
  await blocks.saveGoal(next)
  expect(await blocks.loadGoals()).toEqual([next])
  const step = (date: string, done: boolean) => ({ table: 'tasks' as const, before: null, after: task({ id: crypto.randomUUID(), date, done, goalId: one.id }) })
  await saveChanges([step('2026-12-01', true), step('2026-12-02', true), step('2026-12-03', false), step(DAY, true)])
  expect(await blocks.countSteps(one.id, DAY)).toBe(2)
  await blocks.removeGoal(one.id)
  expect(await blocks.loadGoals()).toEqual([])
  await local.db.exec('delete from tasks')
})

test('a note is saved, ticked and removed, and one changed elsewhere is not written over', async () => {
  const eggs = item({ id: crypto.randomUUID(), title: 'Ovos', updatedAt: '' })
  const first = await blocks.saveItem(eggs)
  const mine = await blocks.saveItem({ ...eggs, details: 'uma dúzia' }, first)
  expect(mine).not.toBe(first)
  await expect(blocks.saveItem({ ...eggs, title: 'Leite' }, first)).rejects.toMatchObject({ kind: 'conflict' })
  const ticked = await blocks.tickItem(eggs.id, true)
  expect(await blocks.loadItems()).toEqual([{ ...eggs, details: 'uma dúzia', done: true, updatedAt: ticked }])
  await blocks.removeItem(eggs.id)
  expect(await blocks.loadItems()).toEqual([])
  await expect(blocks.tickItem(eggs.id, true)).rejects.toMatchObject({ kind: 'conflict' })
})

test('books are saved, moved through the day, and removed', async () => {
  const duna = book({ id: crypto.randomUUID() })
  await books.saveBook(duna)
  await saveChanges([{ table: 'books', before: duna, after: { ...duna, page: 300, shelf: 'finished', finishedOn: DAY } }])
  expect(await books.loadBooks()).toEqual([{ ...duna, page: 300, shelf: 'finished', finishedOn: DAY }])
  await books.removeBook(duna.id)
  expect(await books.loadBooks()).toEqual([])
})

test('a glance at the week, and looking at another day does not start it', async () => {
  await saveRoutines([{ id: crypto.randomUUID(), title: 'Remédios', time: '08:00', durationMin: 5, kind: 'fixed', weekdays: ALL_DAYS, anchor: null, remindMin: null }], [])
  const today = await loadDay(DAY)
  await saveChanges([{ table: 'day_logs', before: today.log, after: { ...today.log, waterGlasses: 3 } }])
  expect(await loadDay(NEXT, false)).toEqual({ date: NEXT, tasks: [], log: { date: NEXT, waterGlasses: 0, sleepMin: null, mood: null, minimum: false }, extras: { ...noExtras(NEXT), workout: true } })
  expect(await blocks.loadGlances(DAY, NEXT)).toEqual([{ date: DAY, water: 3, sleep: null, mood: null, tasks: 1, open: 1 }])
  expect((await loadDay(NEXT)).tasks).toHaveLength(1)
})

test('the shortcut has one code at a time, and disconnecting forgets it', async () => {
  expect(await loadConnection()).toBeNull()
  await saveCode('a'.repeat(64))
  await saveCode('b'.repeat(64))
  expect(await loadConnection()).toEqual({ usedAt: null })
  expect((await local.db.query('select token_hash from step_tokens')).rows).toEqual([{ token_hash: 'b'.repeat(64) }])
  await disconnect()
  expect(await loadConnection()).toBeNull()
})

test('the meals are kept with the other settings', async () => {
  const meals = { ...DEFAULTS.meals, lunch: '13:00' }
  await blocks.saveSettings({ ...DEFAULTS, meals })
  expect((await blocks.loadSettings()).meals).toEqual(meals)
})
