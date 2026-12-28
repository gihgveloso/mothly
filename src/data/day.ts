import { noExtras, type Book, type Change, type DayLog, type DayState, type Extras, type Routine, type Series, type Task } from '../core/types'
import { DataError, toDataError } from './errors'
import { supabase } from './supabase'

export interface Profile {
  focus: string[]
  dayStart: string
  waterGoal: number
}

export type { Routine }

export interface TaskRow {
  id: string
  date: string
  title: string
  time: string | null
  duration_min: number
  kind: Task['kind']
  window_start: string | null
  window_end: string | null
  done: boolean
  routine_id: string | null
  life: Task['life']
  series_id: string | null
  source_uid: string | null
  goal_id: string | null
  remind_min: number | null
}
interface LogRow {
  date: string
  water_glasses: number
  sleep_min: number | null
  mood: DayLog['mood']
  minimum: boolean
}

interface ExtrasRow {
  date: string
  steps: number
  pages: number
  workout: boolean
  quest: number | null
  quest_done: boolean
}

export const TASK_COLUMNS = 'id, date, title, time, duration_min, kind, window_start, window_end, done, routine_id, life, series_id, source_uid, goal_id, remind_min'
const LOG_COLUMNS = 'date, water_glasses, sleep_min, mood, minimum'
const EXTRAS_COLUMNS = 'date, steps, pages, workout, quest, quest_done'

export const toTask = (r: TaskRow): Task => ({
  id: r.id, date: r.date, title: r.title, time: r.time, durationMin: r.duration_min, kind: r.kind,
  windowStart: r.window_start, windowEnd: r.window_end, done: r.done, routineId: r.routine_id,
  life: r.life, seriesId: r.series_id, sourceUid: r.source_uid, goalId: r.goal_id, remindMin: r.remind_min,
})
const fromTask = (t: Task): TaskRow => ({
  id: t.id, date: t.date, title: t.title, time: t.time, duration_min: t.durationMin, kind: t.kind,
  window_start: t.windowStart, window_end: t.windowEnd, done: t.done, routine_id: t.routineId,
  life: t.life, series_id: t.seriesId, source_uid: t.sourceUid, goal_id: t.goalId, remind_min: t.remindMin,
})
const toLog = (r: LogRow): DayLog => ({
  date: r.date, waterGlasses: r.water_glasses, sleepMin: r.sleep_min, mood: r.mood, minimum: r.minimum,
})
const fromLog = (l: DayLog): LogRow => ({
  date: l.date, water_glasses: l.waterGlasses, sleep_min: l.sleepMin, mood: l.mood, minimum: l.minimum,
})
const toExtras = ({ quest_done, ...r }: ExtrasRow): Extras => ({ ...r, questDone: quest_done })
const fromExtras = ({ questDone, ...e }: Extras): ExtrasRow => ({ ...e, quest_done: questDone })
export const fromBook = (b: Book) => ({ id: b.id, title: b.title, author: b.author, pages: b.pages, page: b.page, shelf: b.shelf, finished_on: b.finishedOn })
const fromSeries = (s: Series) => ({
  id: s.id, title: s.title, time: s.time, duration_min: s.durationMin, kind: s.kind, life: s.life, every: s.every,
  weekdays: s.weekdays, starts_on: s.startsOn, ends_on: s.endsOn, birthday: s.birthday, remind_min: s.remindMin,
})

type Reply = { data: unknown; error: { message: string; code?: string } | null }
export async function ask<T>(request: PromiseLike<Reply>): Promise<T> {
  // Otherwise an expired session keeps the client retrying for up to half a minute.
  if (globalThis.navigator?.onLine === false) throw new DataError('offline', 'offline')
  const { data, error } = await request
  if (error) throw toDataError(error)
  return data as T
}

/**
 * Opens a day. The first time, the database copies the daily routines into it.
 * With `open` false it only looks, so that peeking at tomorrow doesn't start it.
 */
export async function loadDay(date: string, open = true): Promise<DayState> {
  if (open) await ask(supabase.rpc('ensure_day', { d: date }))
  const [tasks, log, extras] = await Promise.all([
    ask<TaskRow[]>(supabase.from('tasks').select(TASK_COLUMNS).eq('date', date).order('time')),
    ask<LogRow | null>(supabase.from('day_logs').select(LOG_COLUMNS).eq('date', date).maybeSingle()),
    ask<ExtrasRow | null>(supabase.from('day_extras').select(EXTRAS_COLUMNS).eq('date', date).maybeSingle()).catch((error: unknown) => {
      // Without the tables of 002_blocks.sql the day itself still works.
      if (error instanceof DataError && error.kind === 'setup') return null
      throw error
    }),
  ])
  return { date, tasks: tasks.map(toTask), log: log ? toLog(log) : { date, waterGlasses: 0, sleepMin: null, mood: null, minimum: false }, extras: extras ? toExtras(extras) : noExtras(date) }
}

/** Saves everything or nothing. When undoing, returns how many tasks were left alone because they changed since. */
export function saveChanges(changes: Change[], { undo = false } = {}): Promise<number> {
  const rows = changes.map((c) => {
    if (c.table === 'tasks') return { table: c.table, before: c.before && fromTask(c.before), after: c.after && fromTask(c.after) }
    if (c.table === 'day_logs') return { table: c.table, before: fromLog(c.before), after: fromLog(c.after) }
    if (c.table === 'day_extras') return { table: c.table, before: fromExtras(c.before), after: fromExtras(c.after) }
    if (c.table === 'series') return { table: c.table, before: c.before && fromSeries(c.before), after: c.after && fromSeries(c.after) }
    if (c.table === 'books') return { table: c.table, before: fromBook(c.before), after: fromBook(c.after) }
    return c
  })
  return ask<number>(supabase.rpc('apply_changes', { changes: rows, skip_conflicts: undo }))
}

export async function loadProfile(): Promise<Profile | null> {
  const row = await ask<{ focus: string[]; day_start: string; water_goal: number } | null>(
    supabase.from('profiles').select('focus, day_start, water_goal').maybeSingle(),
  )
  return row && { focus: row.focus, dayStart: row.day_start, waterGoal: row.water_goal }
}

export async function saveProfile(p: Profile): Promise<void> {
  const row = { focus: p.focus, day_start: p.dayStart, water_goal: p.waterGoal }
  await ask(supabase.from('profiles').upsert(row, { onConflict: 'user_id' }))
}

export async function loadRoutines(): Promise<Routine[]> {
  const rows = await ask<{ id: string; title: string; time: string | null; duration_min: number; kind: Task['kind']; weekdays: number[]; anchor: Routine['anchor']; remind_min: number | null }[]>(
    supabase.from('routines').select('id, title, time, duration_min, kind, weekdays, anchor, remind_min').order('time'),
  )
  return rows.map((r) => ({ id: r.id, title: r.title, time: r.time, durationMin: r.duration_min, kind: r.kind, weekdays: r.weekdays, anchor: r.anchor, remindMin: r.remind_min }))
}

export async function saveRoutines(routines: Routine[], removedIds: string[]): Promise<void> {
  if (routines.length) {
    const rows = routines.map((r) => ({ id: r.id, title: r.title, time: r.time, duration_min: r.durationMin, kind: r.kind, weekdays: r.weekdays, anchor: r.anchor, remind_min: r.remindMin }))
    await ask(supabase.from('routines').upsert(rows))
  }
  if (removedIds.length) await ask(supabase.from('routines').delete().in('id', removedIds))
}
