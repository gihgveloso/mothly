// @vitest-environment node
// The data layer against the real migration, in a local Postgres.
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { applyActions, applyChanges, undoChanges } from '../src/core/apply'
import { ALL_DAYS } from '../src/core/types'
import { DAY, NEXT, at, series, task } from '../src/test/make'
import { A, actAs, openDb } from './helpers/db'

const local = vi.hoisted(() => ({}) as { db: PGlite })
vi.mock('../src/data/supabase', async () => {
  const { fakeSupabase } = await import('./helpers/fakeSupabase')
  return { supabase: fakeSupabase(() => local.db) }
})
import { addToInbox, loadInbox, removeFromInbox } from '../src/data/inbox'
import { loadAhead, loadRange, loadSeries } from '../src/data/calendar'
import { loadDay, loadProfile, loadRoutines, saveChanges, saveProfile, saveRoutines } from '../src/data/day'

const R = '20000000-0000-4000-8000-000000000001'
const meds = { id: R, title: 'Remédios', time: '08:00', durationMin: 5, kind: 'flexible' as const, weekdays: ALL_DAYS, anchor: null, remindMin: null }
const newId = () => crypto.randomUUID()

beforeAll(async () => {
  local.db = await openDb()
}, 30_000)
beforeEach(async () => {
  await local.db.exec('reset role; truncate profiles, routines, tasks, day_logs, inbox, settings, day_extras, goals, list_items, series cascade')
  await actAs(local.db, A)
})

test('loadDay twice does not duplicate routines', async () => {
  await saveRoutines([meds], [])
  await loadDay(DAY)
  const { tasks } = await loadDay(DAY)
  expect(tasks).toMatchObject([{ title: 'Remédios', time: '08:00', durationMin: 5, routineId: R, done: false, date: DAY }])
})

test('the main sentence is saved, and undo leaves the day as it was', async () => {
  await saveRoutines([meds], [])
  const before = await loadDay(DAY)
  const { changes } = applyActions(
    before,
    [
      { type: 'complete_task', taskId: before.tasks[0].id },
      { type: 'add_water', glasses: 2 },
      { type: 'add_task', title: 'Gym', date: DAY, time: '18:00', durationMin: 60, kind: 'flexible' },
    ],
    at('09:00'),
    newId,
  )
  await saveChanges(changes)
  const after = await loadDay(DAY)
  expect(after.log.waterGlasses).toBe(2)
  expect(after.tasks.map((t) => [t.title, t.time, t.done])).toEqual([['Remédios', '08:00', true], ['Gym', '18:00', false]])

  expect(await saveChanges(undoChanges(after, changes), { undo: true })).toBe(0)
  expect(await loadDay(DAY)).toEqual(before)
})

test('minimum day survives reopening the app, and undo fetches tasks back from tomorrow', async () => {
  await saveRoutines([{ ...meds, durationMin: 90 }], [])
  await loadDay(DAY)
  const extra = [10, 15, 20, 60].map((durationMin) => task({ id: newId(), title: `${durationMin}`, durationMin }))
  await saveChanges(extra.map((after) => ({ table: 'tasks', before: null, after })))
  const before = await loadDay(DAY)

  const { changes } = applyActions(before, [{ type: 'minimum_day' }], at('09:00'), newId)
  await saveChanges(changes)
  const after = await loadDay(DAY)
  expect(after.tasks.map((t) => t.title).sort()).toEqual(['10', '15', '20'])
  expect((await loadDay(NEXT)).tasks.map((t) => t.title).sort()).toEqual(['60', 'Remédios'])

  await saveChanges(undoChanges(after, changes), { undo: true })
  const back = await loadDay(DAY)
  const byId = (s: typeof back) => [...s.tasks].sort((a, b) => a.id.localeCompare(b.id))
  expect(byId(back)).toEqual(byId(before))
  expect(applyChanges(after, []).tasks).toHaveLength(3)
})

test('pages said out loud are saved with the day, and undo takes them back', async () => {
  const before = await loadDay(DAY)
  const { changes } = applyActions(before, [{ type: 'add_pages', pages: 20 }, { type: 'add_item', list: 'Ideas', title: 'Reel' }], at('09:00'), newId)
  await saveChanges(changes)
  const after = await loadDay(DAY)
  expect(after.extras).toMatchObject({ pages: 20, steps: 0 })
  expect(await saveChanges(undoChanges(after, changes), { undo: true })).toBe(0)
  expect(await loadDay(DAY)).toEqual(before)
  expect((await local.db.query('select * from list_items')).rows).toEqual([])
})

test('looking ahead shows the routines of that day without beginning it', async () => {
  await saveRoutines([meds, { ...meds, id: newId(), title: 'Gym', weekdays: [1] }], [])
  const ahead = await loadAhead(NEXT)
  expect(ahead.tasks).toMatchObject([{ id: `${R}:${NEXT}`, title: 'Remédios', routineId: R }])
  expect((await loadDay(NEXT, false)).tasks).toEqual([])
})

test('a routine keeps its meal and reminder, and brings the reminder to its day, also one written ahead', async () => {
  const lunch = { ...meds, time: '12:30', anchor: 'lunch' as const, remindMin: 0 }
  await saveRoutines([lunch], [])
  expect(await loadRoutines()).toEqual([lunch])
  expect((await loadDay(DAY)).tasks).toMatchObject([{ time: '12:30', remindMin: 0 }])
  expect((await loadAhead(NEXT)).tasks).toMatchObject([{ time: '12:30', remindMin: 0 }])
})

test('a week brings its tasks, what repeats and what was skipped', async () => {
  const pilates = series({ id: newId(), weekdays: [1, 2] })
  await saveChanges([{ table: 'series', before: null, after: pilates }])
  const { tasks } = await loadDay(DAY)
  expect(tasks).toMatchObject([{ title: 'Pilates', life: 'sport', seriesId: pilates.id }])
  await saveChanges([{ table: 'tasks', before: tasks[0], after: null }])
  await saveChanges([{ table: 'tasks', before: null, after: task({ id: newId(), title: 'Prova', date: NEXT, life: 'study', sourceUid: 'u1' }) }])
  expect(await loadRange(DAY, NEXT)).toMatchObject({
    tasks: [{ title: 'Prova', life: 'study', sourceUid: 'u1' }], series: [pilates], skips: [{ seriesId: pilates.id, date: DAY }],
  })
  expect(await loadSeries()).toEqual([pilates])
})

test('a stale edit is reported as a conflict', async () => {
  await expect(saveChanges([{ table: 'tasks', before: task({ id: newId() }), after: null }])).rejects.toMatchObject({ kind: 'conflict' })
})

test('profile and routines are saved and edited', async () => {
  expect(await loadProfile()).toBeNull()
  await saveProfile({ focus: ['health'], dayStart: '06:30', waterGoal: 10 })
  await saveProfile({ focus: ['health'], dayStart: '06:30', waterGoal: 6 })
  expect(await loadProfile()).toEqual({ focus: ['health'], dayStart: '06:30', waterGoal: 6 })

  const other = { ...meds, id: newId(), title: 'Ler', time: null }
  await saveRoutines([meds, other], [])
  await saveRoutines([{ ...meds, title: 'Remédio da manhã' }], [other.id])
  expect(await loadRoutines()).toEqual([{ ...meds, title: 'Remédio da manhã' }])
})

test('sentences wait in the inbox until they are removed', async () => {
  const first = await addToInbox('gym at 6')
  await addToInbox('dois copos')
  expect((await loadInbox()).map((i) => i.text)).toEqual(['gym at 6', 'dois copos'])
  await removeFromInbox(first.id)
  expect((await loadInbox()).map((i) => i.text)).toEqual(['dois copos'])
})
