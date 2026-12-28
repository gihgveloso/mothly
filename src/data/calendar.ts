import { daysOf, type Range } from '../core/series'
import type { DayState, Series, Task } from '../core/types'
import { TASK_COLUMNS, ask, loadDay, loadRoutines, toTask, type TaskRow } from './day'
import { supabase } from './supabase'

export interface SeriesRow {
  id: string
  title: string
  time: string | null
  duration_min: number
  kind: Task['kind']
  life: Task['life']
  every: Series['every']
  weekdays: number[]
  starts_on: string
  ends_on: string | null
  birthday: boolean
  remind_min: number | null
}
const SERIES_COLUMNS = 'id, title, time, duration_min, kind, life, every, weekdays, starts_on, ends_on, birthday, remind_min'

const toSeries = (r: SeriesRow): Series => ({
  id: r.id, title: r.title, time: r.time, durationMin: r.duration_min, kind: r.kind, life: r.life, every: r.every,
  weekdays: r.weekdays, startsOn: r.starts_on, endsOn: r.ends_on, birthday: r.birthday, remindMin: r.remind_min,
})

export async function loadSeries(): Promise<Series[]> {
  return (await ask<SeriesRow[]>(supabase.from('series').select(SERIES_COLUMNS).order('starts_on'))).map(toSeries)
}

/** Everything written between two dates, and what repeats. Looking at a day doesn't begin it. */
export async function loadRange(from: string, to: string): Promise<Range> {
  const [tasks, series, skips, routines, routineSkips] = await Promise.all([
    ask<TaskRow[]>(supabase.from('tasks').select(TASK_COLUMNS).gte('date', from).lte('date', to).order('time')),
    loadSeries(),
    ask<{ series_id: string; date: string }[]>(supabase.from('series_skips').select('series_id, date').gte('date', from).lte('date', to)),
    loadRoutines(),
    ask<{ routine_id: string; date: string }[]>(supabase.from('routine_skips').select('routine_id, date').gte('date', from).lte('date', to)),
  ])
  return {
    tasks: tasks.map(toTask), series, routines,
    skips: skips.map((k) => ({ seriesId: k.series_id, date: k.date })),
    routineSkips: routineSkips.map((k) => ({ routineId: k.routine_id, date: k.date })),
  }
}

/** A day that has not begun, with everything that is planned for it. */
export async function loadAhead(date: string): Promise<DayState> {
  const [state, range] = await Promise.all([loadDay(date, false), loadRange(date, date)])
  const planned = daysOf(range, date, date, '')[0].items.filter((i) => i.virtual).map((i) => i.task)
  return { ...state, tasks: [...state.tasks, ...planned] }
}

/** What came from calendar files, from a date on. */
export async function loadImported(from: string): Promise<Task[]> {
  const rows = await ask<TaskRow[]>(supabase.from('tasks').select(TASK_COLUMNS).gte('source_uid', '').gte('date', from).order('date'))
  return rows.map(toTask)
}
