// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { addDays } from '../src/core/date'
import { occursOn } from '../src/core/series'
import type { Series } from '../src/core/types'
import { series as makeSeries } from '../src/test/make'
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
  await db.exec('reset role; truncate profiles, routines, tasks, day_logs, inbox, settings, day_extras, goals, list_items, series, books, push_devices, step_tokens cascade')
  await actAs(db, A)
})

const task = (over: object = {}) => ({
  id: T1, date: DAY, title: 'Gym', time: '18:00', duration_min: 60, kind: 'flexible',
  window_start: null, window_end: null, done: false, routine_id: null, ...over,
})
const S1 = '30000000-0000-4000-8000-000000000001'
const weekly = (over: object = {}) => ({
  id: S1, title: 'Pilates', time: '09:00', duration_min: 60, kind: 'flexible', life: 'sport', every: 'week',
  weekdays: [1], starts_on: DAY, ends_on: null, birthday: false, ...over,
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
    books: `insert into books(user_id, title) values ('${A}', 'Dom Casmurro')`,
    series: `insert into series(user_id, title, every, starts_on) values ('${A}', 'Pilates', 'month', '${DAY}')`,
    series_skips: `insert into series_skips(user_id, series_id, date) values ('${A}', '${S1}', '${DAY}')`,
    routine_skips: `insert into routine_skips(user_id, routine_id, date) values ('${A}', '${R1}', '${DAY}')`,
    push_devices: `insert into push_devices(user_id, endpoint, p256dh, auth, tz) values ('${A}', 'https://web.push.apple.com/x', 'k', 'a', 'UTC')`,
    step_tokens: `insert into step_tokens(user_id, token_hash) values ('${A}', '${'a'.repeat(64)}')`,
    inbox: `insert into inbox(user_id, text) values ('${A}', 'gym at 6')`,
  }
  for (const [table, insert] of Object.entries(inserts)) {
    test(`user B cannot read or write user A rows in ${table}`, async () => {
      if (table === 'routine_skips') await db.exec(`insert into routines(id, title) values ('${R1}', 'Ler')`)
      if (table === 'series_skips') await apply([{ table: 'series', before: null, after: weekly() }])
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

  test('a routine only joins its own days', async () => {
    await db.exec("update routines set weekdays = '{2,4}'")
    await db.query('select ensure_day($1)', [DAY])
    await db.query('select ensure_day($1)', [NEXT])
    expect(await rows('select date::text from tasks')).toEqual([{ date: NEXT }])
  })

  test('a day arranged ahead keeps what was changed, removed or moved', async () => {
    const R2 = '20000000-0000-4000-8000-000000000002'
    const R3 = '20000000-0000-4000-8000-000000000003'
    await db.exec(`insert into routines(id, title, time) values ('${R2}', 'Ler', '20:00'), ('${R3}', 'Gym', '18:00')`)
    const write = async (id: string, routine_id: string, title: string, time: string, after: object | null) => {
      const one = task({ id, date: NEXT, title, time, routine_id })
      await apply([{ table: 'tasks', before: null, after: one }, { table: 'tasks', before: one, after: after && { ...one, ...after } }])
    }
    await write(T1, R1, 'Remédios', '08:00', { time: '09:30' })
    await write('10000000-0000-4000-8000-000000000002', R2, 'Ler', '20:00', null)
    await write('10000000-0000-4000-8000-000000000003', R3, 'Gym', '18:00', { date: DAY, routine_id: null })
    await db.query('select ensure_day($1)', [NEXT])
    expect(await rows('select title, date::text, time from tasks order by date')).toEqual([
      { title: 'Gym', date: DAY, time: '18:00' }, { title: 'Remédios', date: NEXT, time: '09:30' },
    ])
  })

  test('deleting a routine keeps the days already lived', async () => {
    await db.query('select ensure_day($1)', [DAY])
    await db.exec('delete from routines')
    expect(await rows('select title, routine_id from tasks')).toEqual([{ title: 'Remédios', routine_id: null }])
  })
})

describe('meals and reminders on tasks', () => {
  const S2 = '30000000-0000-4000-8000-000000000002'
  test('a day copies the reminder of its routines and repetitions', async () => {
    await db.exec(`insert into routines(id, title, time, anchor, remind_min) values ('${R1}', 'Remédio', '12:30', 'lunch', 0)`)
    await apply([{ table: 'series', before: null, after: weekly({ id: S2, remind_min: 15 }) }])
    await db.query('select ensure_day($1)', [DAY])
    expect(await rows('select title, time, remind_min from tasks order by time')).toEqual([
      { title: 'Pilates', time: '09:00', remind_min: 15 }, { title: 'Remédio', time: '12:30', remind_min: 0 },
    ])
  })

  test('the published version ticks and edits without losing the reminder', async () => {
    await apply([{ table: 'tasks', before: null, after: task({ remind_min: 10 }) }])
    await apply([{ table: 'tasks', before: task(), after: task({ done: true }) }])
    expect(await rows('select done, remind_min from tasks')).toEqual([{ done: true, remind_min: 10 }])
    await apply([{ table: 'tasks', before: task({ done: true, remind_min: 10 }), after: task({ remind_min: null }) }])
    expect(await rows('select remind_min from tasks')).toEqual([{ remind_min: null }])
    await apply([{ table: 'series', before: null, after: weekly({ remind_min: 5 }) }])
    await apply([{ table: 'series', before: weekly(), after: weekly({ title: 'Yoga' }) }])
    expect(await rows('select title, remind_min from series')).toEqual([{ title: 'Yoga', remind_min: 5 }])
  })

  test('nobody opens a day without being signed in', async () => {
    await actAs(db, null)
    await expect(db.query('select ensure_day($1)', [DAY])).rejects.toThrow(/permission denied/)
  })
})

describe('series', () => {
  const open = (d: string) => db.query('select ensure_day($1)', [d])
  const add = (over: object = {}) => apply([{ table: 'series', before: null, after: weekly(over) }])
  const titles = () => rows('select title, date::text, series_id from tasks order by date')

  test('join their day when it begins, even when it had already begun', async () => {
    await open(DAY)
    await add()
    await open(DAY)
    await open(DAY)
    await open(NEXT)
    expect(await rows('select title, time, life, duration_min, series_id from tasks')).toEqual([
      { title: 'Pilates', time: '09:00', life: 'sport', duration_min: 60, series_id: S1 },
    ])
  })

  test('the database and the app agree on every day of 2027 and 2028', async () => {
    const all = [
      weekly({ weekdays: [1, 4] }), weekly({ every: 'month', starts_on: '2026-12-31' }), weekly({ every: 'month', starts_on: '2027-01-30', ends_on: '2028-03-01' }),
      weekly({ every: 'year', starts_on: '2024-02-29' }), weekly({ every: 'year', starts_on: '2027-06-15' }), weekly({ every: 'week', weekdays: [] }),
    ]
    for (const s of all) {
      const inDb = (await rows(`select d::date::text as d from generate_series('2027-01-01'::date, '2028-12-31', '1 day') d
        where occurs_on(jsonb_populate_record(null::series, '${JSON.stringify(s)}'), d::date)`)).map((r) => r.d)
      const app = { ...makeSeries(), every: s.every as Series['every'], weekdays: s.weekdays, startsOn: s.starts_on, endsOn: s.ends_on as string | null }
      const inApp = Array.from({ length: 731 }, (_, i) => addDays('2027-01-01', i)).filter((d) => occursOn(app, d))
      expect(inDb).toEqual(inApp)
    }
  })

  test('a removed occurrence does not come back, and undo brings it back', async () => {
    await add()
    await open(DAY)
    const [{ id }] = await rows('select id from tasks')
    const one = task({ id, title: 'Pilates', time: '09:00', series_id: S1 })
    await apply([{ table: 'tasks', before: one, after: null }])
    await open(DAY)
    expect(await titles()).toEqual([])
    await apply([{ table: 'tasks', before: null, after: one }], true)
    await open(DAY)
    expect(await titles()).toHaveLength(1)
    expect(await rows('select * from series_skips')).toEqual([])
  })

  test('a moved occurrence leaves its old day, also when the app that moved it knows nothing about series', async () => {
    await add({ weekdays: [1, 2] })
    await open(DAY)
    const [{ id }] = await rows('select id from tasks')
    const one = task({ id, title: 'Pilates', time: '09:00' })
    await apply([{ table: 'tasks', before: one, after: { ...one, date: NEXT } }])
    await open(DAY)
    await open(NEXT)
    expect(await titles()).toEqual([{ title: 'Pilates', date: NEXT, series_id: null }, { title: 'Pilates', date: NEXT, series_id: S1 }])
    // Undo from the new app puts it back in the series.
    await apply([{ table: 'tasks', before: { ...one, date: NEXT, series_id: null }, after: { ...one, series_id: S1 } }], true)
    await open(DAY)
    expect((await titles()).map((t) => t.date)).toEqual([DAY, NEXT])
  })

  test('ticking from the published version keeps the colour and the series', async () => {
    await add()
    await open(DAY)
    const [{ id }] = await rows('select id from tasks')
    const one = task({ id, title: 'Pilates', time: '09:00' })
    await apply([{ table: 'tasks', before: one, after: { ...one, done: true } }])
    expect(await rows('select done, life, series_id from tasks')).toEqual([{ done: true, life: 'sport', series_id: S1 }])
  })

  test('changing and deleting a series keeps the days already lived', async () => {
    await add()
    await open(DAY)
    await apply([{ table: 'series', before: weekly(), after: weekly({ title: 'Yoga', weekdays: [2, 5] }) }])
    expect(await rows('select title, weekdays from series')).toEqual([{ title: 'Yoga', weekdays: [2, 5] }])
    await apply([{ table: 'series', before: weekly(), after: null }])
    expect(await titles()).toEqual([{ title: 'Pilates', date: DAY, series_id: null }])
  })

  test('user B cannot touch the series of user A', async () => {
    await add()
    await actAs(db, B)
    await apply([{ table: 'series', before: weekly(), after: weekly({ title: 'Hacked' }) }], true)
    await apply([{ table: 'series', before: weekly(), after: null }], true)
    await open(DAY)
    expect(await titles()).toEqual([])
    await actAs(db, A)
    expect(await rows('select title from series')).toEqual([{ title: 'Pilates' }])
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
    await db.exec(readFileSync('supabase/migrations/006_reminders.sql', 'utf8'))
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

describe('notes, goals and books', () => {
  const G1 = '40000000-0000-4000-8000-000000000001'
  const B1 = '50000000-0000-4000-8000-000000000001'
  const note = { id: T1, list: 'Ideas', title: 'Podcast', done: false, details: 'about robots' }
  const book = (over: object = {}) => ({ id: B1, title: 'Duna', author: '', pages: 300, page: 40, shelf: 'reading', finished_on: null, ...over })
  const addBook = () => db.exec(`insert into books(id, title, pages, page, shelf) values ('${B1}', 'Duna', 300, 40, 'reading')`)

  test('a note keeps its details, and undo of a sentence leaves one with new details alone', async () => {
    await apply([{ table: 'list_items', before: null, after: note }])
    expect(await rows('select title, details from list_items')).toEqual([{ title: 'Podcast', details: 'about robots' }])
    expect(await apply([{ table: 'list_items', before: { ...note, details: '' }, after: null }], true)).toBe(1)
    expect(await apply([{ table: 'list_items', before: note, after: null }], true)).toBe(0)
  })

  test('any change to a note moves its date, also from the published version', async () => {
    await db.exec(`insert into list_items(id, list, title, updated_at) values ('${T1}', 'Home', 'Plants', '2026-01-01')`)
    await db.exec("update list_items set done = true")
    expect(await rows("select updated_at > '2026-12-01' as moved from list_items")).toEqual([{ moved: true }])
  })

  test('a step belongs to its goal, and stays when the goal is deleted', async () => {
    await db.exec(`insert into goals(id, title) values ('${G1}', 'Run 10k')`)
    expect(await rows('select year, step, done_on from goals')).toEqual([{ year: 2027, step: '', done_on: null }])
    await apply([{ table: 'tasks', before: null, after: task({ goal_id: G1 }) }])
    // The published version doesn't send goal_id.
    await apply([{ table: 'tasks', before: task(), after: task({ done: true }) }])
    expect(await rows('select done, goal_id from tasks')).toEqual([{ done: true, goal_id: G1 }])
    await db.exec('delete from goals')
    expect(await rows('select done, goal_id from tasks')).toEqual([{ done: true, goal_id: null }])
    await apply([{ table: 'tasks', before: task({ done: true }), after: task({ done: false, goal_id: G1 }) }])
    expect(await rows('select done, goal_id from tasks')).toEqual([{ done: false, goal_id: null }])
  })

  test('the page of a book moves by the difference, inside the book', async () => {
    await addBook()
    await apply([{ table: 'books', before: book(), after: book({ page: 60 }) }])
    await apply([{ table: 'books', before: book(), after: book({ page: 45 }) }])
    expect(await rows('select page from books')).toEqual([{ page: 65 }])
    await apply([{ table: 'books', before: book({ page: 60 }), after: book() }], true)
    expect(await rows('select page from books')).toEqual([{ page: 45 }])
    await apply([{ table: 'books', before: book({ page: 0 }), after: book({ page: 299 }) }])
    expect(await rows('select page from books')).toEqual([{ page: 300 }])
  })

  test('finishing a book can be undone, and user B cannot move it', async () => {
    await addBook()
    const done = book({ shelf: 'finished', finished_on: DAY })
    await apply([{ table: 'books', before: book(), after: done }])
    expect(await rows('select shelf, finished_on::text from books')).toEqual([{ shelf: 'finished', finished_on: DAY }])
    await actAs(db, B)
    await apply([{ table: 'books', before: done, after: book({ page: 0 }) }], true)
    await actAs(db, A)
    await apply([{ table: 'books', before: done, after: book() }], true)
    expect(await rows('select shelf, finished_on, page from books')).toEqual([{ shelf: 'reading', finished_on: null, page: 40 }])
  })
})

describe('steps from the iPhone', () => {
  const CODE = 'a-code-that-only-the-shortcut-knows'
  const hash = "encode(sha256(convert_to('" + CODE + "', 'UTF8')), 'hex')"
  const connect = () => db.exec(`insert into step_tokens(token_hash) values (${hash}) on conflict (user_id) do update set token_hash = excluded.token_hash`)
  /** The shortcut calls without signing in. */
  const send = async (code: string, date: unknown, steps: unknown) => {
    await actAs(db, null)
    const reply = await db.query('select log_steps($1, $2::date, $3::numeric)', [code, date, steps])
    await actAs(db, A)
    return reply.rows
  }
  const today = async (n = 0) => String((await rows(`select (now() at time zone 'UTC')::date + ${n} as d`))[0].d)
  const steps = () => rows('select steps from day_extras')

  test('the right code writes the steps of the day, and only steps', async () => {
    await connect()
    const day = await today()
    await apply([{ table: 'day_extras', before: extras({ date: day }), after: extras({ date: day, pages: 12, workout: true }) }])
    await send(CODE, day, 6543.6)
    expect(await rows('select steps, pages, workout from day_extras')).toEqual([{ steps: 6544, pages: 12, workout: true }])
    expect(await rows('select used_at is not null as used from step_tokens')).toEqual([{ used: true }])
  })

  test('a wrong code changes nothing and says nothing', async () => {
    await connect()
    const day = await today()
    const right = await send(CODE, day, 100)
    expect(await send('another', day, 9000)).toEqual(right)
    expect(await steps()).toEqual([{ steps: 100 }])
  })

  test('a lower number never replaces a higher one', async () => {
    await connect()
    const day = await today()
    await send(CODE, day, 8000)
    await send(CODE, day, 3000)
    expect(await steps()).toEqual([{ steps: 8000 }])
    await send(CODE, day, 9_999_999_999)
    expect(await steps()).toEqual([{ steps: 200_000 }])
  })

  test('a new code cancels the old one', async () => {
    await connect()
    await db.exec(`update step_tokens set token_hash = '${'b'.repeat(64)}'`)
    await send(CODE, await today(), 5000)
    expect(await steps()).toEqual([])
  })

  test('a date more than two days away is refused, and so is nothing at all', async () => {
    await connect()
    await send(CODE, await today(-3), 5000)
    await send(CODE, await today(3), 5000)
    await send(CODE, await today(), null)
    expect(await steps()).toEqual([])
    // The shortcut may send the time along with the day.
    await send(CODE, `${await today(-1)}T21:30:00-03:00`, 5000)
    expect(await rows('select date::text, steps from day_extras')).toEqual([{ date: await today(-1), steps: 5000 }])
  })

  test('the code itself is never in the database, and nobody without it can read anything', async () => {
    await connect()
    expect(JSON.stringify(await rows('select * from step_tokens'))).not.toContain(CODE)
    await actAs(db, null)
    await expect(db.query('select * from step_tokens')).rejects.toThrow(/permission denied/)
  })
})
