// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { A, B, actAs, openDb } from './helpers/db'

const DAY = '2026-12-28'
const NEXT = '2026-12-29'
const T1 = '10000000-0000-4000-8000-000000000001'
const R1 = '20000000-0000-4000-8000-000000000001'

let db: PGlite
beforeAll(async () => {
  db = await openDb()
}, 30_000)
beforeEach(async () => {
  await db.exec('reset role; truncate profiles, routines, tasks, day_logs, inbox, settings, day_extras, goals, list_items cascade')
  await actAs(db, A)
})

const task = (over: object = {}) => ({
  id: T1, date: DAY, title: 'Gym', time: '18:00', duration_min: 60, kind: 'flexible',
  window_start: null, window_end: null, done: false, routine_id: null, ...over,
})
const log = (over: object = {}) => ({ date: DAY, water_glasses: 0, sleep_min: null, mood: null, minimum: false, ...over })
const apply = async (changes: object[], skip = false) =>
  (await db.query<{ n: number }>('select apply_changes($1::jsonb, $2) as n', [JSON.stringify(changes), skip])).rows[0].n
const extras = (over: object = {}) => ({ date: DAY, steps: 0, pages: 0, workout: false, quest: null, quest_done: false, ...over })
const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows

describe('isolation', () => {
  const inserts: Record<string, string> = {
    profiles: `insert into profiles(user_id) values ('${A}')`,
    routines: `insert into routines(user_id, title) values ('${A}', 'Remédios')`,
    tasks: `insert into tasks(user_id, date, title) values ('${A}', '${DAY}', 'Gym')`,
    day_logs: `insert into day_logs(user_id, date) values ('${A}', '${DAY}')`,
    settings: `insert into settings(user_id) values ('${A}')`,
    day_extras: `insert into day_extras(user_id, date) values ('${A}', '${DAY}')`,
    goals: `insert into goals(user_id, title) values ('${A}', 'Run 10k')`,
    list_items: `insert into list_items(user_id, list, title) values ('${A}', 'Groceries', 'Eggs')`,
    inbox: `insert into inbox(user_id, text) values ('${A}', 'gym at 6')`,
  }
  for (const [table, insert] of Object.entries(inserts)) {
    test(`user B cannot read or write user A rows in ${table}`, async () => {
      await db.exec(insert)
      expect(await rows(`select * from ${table}`)).toHaveLength(1)

      await actAs(db, B)
      expect(await rows(`select * from ${table}`)).toHaveLength(0)
      await expect(db.exec(insert)).rejects.toThrow(/row-level security/)
      await db.exec(`update ${table} set user_id = user_id`)
      expect((await db.query(`delete from ${table}`)).affectedRows).toBe(0)

      await actAs(db, null)
      await expect(db.query(`select * from ${table}`)).rejects.toThrow(/permission denied/)
    })
  }

  test('user B cannot change user A tasks through apply_changes', async () => {
    await apply([{ table: 'tasks', before: null, after: task() }])
    await actAs(db, B)
    await expect(apply([{ table: 'tasks', before: task(), after: null }])).rejects.toThrow(/conflict/)
    await actAs(db, A)
    expect(await rows('select * from tasks')).toHaveLength(1)
  })
})

describe('ensure_day', () => {
  beforeEach(async () => {
    await db.exec(`insert into routines(id, title, time, duration_min) values ('${R1}', 'Remédios', '08:00', 5)`)
  })

  test('adds the routines once, even if one is removed afterwards', async () => {
    await db.query('select ensure_day($1)', [DAY])
    await db.query('select ensure_day($1)', [DAY])
    expect(await rows('select title, time from tasks')).toEqual([{ title: 'Remédios', time: '08:00' }])

    await db.exec('delete from tasks')
    await db.query('select ensure_day($1)', [DAY])
    expect(await rows('select * from tasks')).toHaveLength(0)
  })

  test('deleting a routine keeps the days already lived', async () => {
    await db.query('select ensure_day($1)', [DAY])
    await db.exec('delete from routines')
    expect(await rows('select title, routine_id from tasks')).toEqual([{ title: 'Remédios', routine_id: null }])
  })
})

describe('apply_changes', () => {
  test('is all or nothing', async () => {
    await expect(
      apply([
        { table: 'tasks', before: null, after: task() },
        { table: 'tasks', before: task({ id: R1 }), after: null },
      ]),
    ).rejects.toThrow(/conflict/)
    expect(await rows('select * from tasks')).toHaveLength(0)
  })

  test('undo brings back a task sent to tomorrow', async () => {
    await apply([{ table: 'tasks', before: null, after: task() }])
    await apply([{ table: 'tasks', before: task(), after: task({ date: NEXT }) }])
    expect(await apply([{ table: 'tasks', before: task({ date: NEXT }), after: task() }], true)).toBe(0)
    expect(await rows('select date::text, time from tasks')).toEqual([{ date: DAY, time: '18:00' }])
  })

  test('undo leaves a task edited since then alone', async () => {
    await apply([{ table: 'tasks', before: null, after: task({ date: NEXT, title: 'Yoga' }) }])
    expect(await apply([{ table: 'tasks', before: task({ date: NEXT }), after: task() }], true)).toBe(1)
    expect(await rows('select title, date::text from tasks')).toEqual([{ title: 'Yoga', date: NEXT }])
  })

  test('water adds up across two devices and never goes below zero', async () => {
    await apply([{ table: 'day_logs', before: log(), after: log({ water_glasses: 2 }) }])
    await apply([{ table: 'day_logs', before: log(), after: log({ water_glasses: 1 }) }])
    expect(await rows('select water_glasses from day_logs')).toEqual([{ water_glasses: 3 }])
    await apply([{ table: 'day_logs', before: log({ water_glasses: 9 }), after: log() }])
    expect(await rows('select water_glasses from day_logs')).toEqual([{ water_glasses: 0 }])
  })

  test('undoing the mood keeps a newer mood, and other fields are untouched', async () => {
    await apply([{ table: 'day_logs', before: log(), after: log({ mood: 'rainy', sleep_min: 420 }) }])
    await apply([{ table: 'day_logs', before: log({ mood: 'rainy' }), after: log({ mood: 'sunny' }) }])
    await apply([{ table: 'day_logs', before: log({ mood: 'rainy' }), after: log() }], true)
    expect(await rows('select mood, sleep_min from day_logs')).toEqual([{ mood: 'sunny', sleep_min: 420 }])
  })

  test('adds pages and steps by difference, and other fields only when they changed', async () => {
    await apply([{ table: 'day_extras', before: extras(), after: extras({ pages: 20, workout: true }) }])
    await apply([{ table: 'day_extras', before: extras(), after: extras({ pages: 5, steps: 900, quest: 3 }) }])
    expect(await rows('select pages, steps, workout, quest from day_extras')).toEqual([{ pages: 25, steps: 900, workout: true, quest: 3 }])
    await apply([{ table: 'day_extras', before: extras({ pages: 90 }), after: extras() }])
    await apply([{ table: 'day_extras', before: extras(), after: extras({ steps: 199_999 }) }])
    expect(await rows('select pages, steps from day_extras')).toEqual([{ pages: 0, steps: 200_000 }])
  })

  test('undoing the quest keeps a newer one', async () => {
    await apply([{ table: 'day_extras', before: extras(), after: extras({ quest: 1 }) }])
    await apply([{ table: 'day_extras', before: extras({ quest: 1 }), after: extras({ quest: 2 }) }])
    await apply([{ table: 'day_extras', before: extras({ quest: 1 }), after: extras() }], true)
    expect(await rows('select quest from day_extras')).toEqual([{ quest: 2 }])
  })

  test('a list item is added, and undo removes it unless it changed since', async () => {
    const milk = { id: T1, list: 'Groceries', title: 'Leite', done: false }
    await apply([{ table: 'list_items', before: null, after: milk }])
    await actAs(db, B)
    expect(await apply([{ table: 'list_items', before: milk, after: null }], true)).toBe(1)
    await actAs(db, A)
    await db.exec('update list_items set done = true')
    expect(await apply([{ table: 'list_items', before: milk, after: null }], true)).toBe(1)
    await db.exec('update list_items set done = false')
    expect(await apply([{ table: 'list_items', before: milk, after: null }], true)).toBe(0)
    expect(await rows('select * from list_items')).toEqual([])
  })

  test('running the migration again changes nothing', async () => {
    await db.exec('reset role')
    await db.exec(readFileSync('supabase/migrations/003_phrase.sql', 'utf8'))
    await actAs(db, null)
    await expect(apply([])).rejects.toThrow(/permission denied/)
    await actAs(db, A)
    expect(await apply([])).toBe(0)
  })

  test('undo works after the routine itself was deleted', async () => {
    await apply([{ table: 'tasks', before: null, after: task({ routine_id: R1 }) }])
    expect(await rows('select routine_id from tasks')).toEqual([{ routine_id: null }])
  })
})
