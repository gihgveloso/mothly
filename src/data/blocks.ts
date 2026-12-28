import { DEFAULTS, readSettings, type Settings } from '../core/blocks'
import type { Extras, Goal, ListItem, Mood } from '../core/types'
import { ask } from './day'
import { DataError, toDataError } from './errors'
import { supabase } from './supabase'

export interface DayGlance {
  date: string
  water: number
  sleep: number | null
  mood: Mood | null
  tasks: number
  open: number
}

/** A few numbers for each day that has something in it. */
export async function loadGlances(from: string, to: string): Promise<DayGlance[]> {
  const [logs, tasks] = await Promise.all([
    ask<{ date: string; water_glasses: number; sleep_min: number | null; mood: Mood | null }[]>(
      supabase.from('day_logs').select('date, water_glasses, sleep_min, mood').gte('date', from).lte('date', to),
    ),
    ask<{ date: string; done: boolean }[]>(supabase.from('tasks').select('date, done').gte('date', from).lte('date', to)),
  ])
  const days = new Map<string, DayGlance>()
  const at = (date: string) => {
    const day = days.get(date) ?? { date, water: 0, sleep: null, mood: null, tasks: 0, open: 0 }
    days.set(date, day)
    return day
  }
  for (const l of logs) Object.assign(at(l.date), { water: l.water_glasses, sleep: l.sleep_min, mood: l.mood })
  for (const t of tasks) {
    at(t.date).tasks++
    if (!t.done) at(t.date).open++
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export async function loadSettings(): Promise<Settings> {
  const row = await ask<{ data: unknown } | null>(supabase.from('settings').select('data').maybeSingle())
  return row ? readSettings(row.data) : DEFAULTS
}
export async function saveSettings(settings: Settings): Promise<void> {
  await ask(supabase.from('settings').upsert({ data: settings }, { onConflict: 'user_id' }))
}

export async function loadExtras(from: string, to: string): Promise<Extras[]> {
  const rows = await ask<{ date: string; steps: number; pages: number; workout: boolean; quest: number | null; quest_done: boolean }[]>(
    supabase.from('day_extras').select('date, steps, pages, workout, quest, quest_done').gte('date', from).lte('date', to),
  )
  return rows.map(({ quest_done, ...r }) => ({ ...r, questDone: quest_done }))
}
interface GoalRow { id: string; title: string; why: string; if_text: string; then_text: string; year: number; step: string; done_on: string | null }
export async function loadGoals(): Promise<Goal[]> {
  const rows = await ask<GoalRow[]>(supabase.from('goals').select('id, title, why, if_text, then_text, year, step, done_on').order('created_at'))
  return rows.map((g) => ({ id: g.id, title: g.title, why: g.why, ifText: g.if_text, thenText: g.then_text, year: g.year, step: g.step, doneOn: g.done_on }))
}
export async function saveGoal(g: Goal): Promise<void> {
  const row: GoalRow = { id: g.id, title: g.title, why: g.why, if_text: g.ifText, then_text: g.thenText, year: g.year, step: g.step, done_on: g.doneOn }
  await ask(supabase.from('goals').upsert(row))
}
export async function removeGoal(id: string): Promise<void> {
  await ask(supabase.from('goals').delete().eq('id', id))
}
/** How many steps of a goal were taken, without the ones of the day on screen. */
export async function countSteps(goalId: string, except: string): Promise<number> {
  if (globalThis.navigator?.onLine === false) throw new DataError('offline', 'offline')
  const { count, error } = await supabase.from('tasks').select('id', { count: 'exact', head: true }).eq('goal_id', goalId).eq('done', true).neq('date', except)
  if (error) throw toDataError(error)
  return count ?? 0
}

interface ItemRow { id: string; list: string; title: string; done: boolean; details: string; updated_at: string }
export async function loadItems(): Promise<ListItem[]> {
  // The newest ones, should there ever be more than the database sends at once.
  const rows = await ask<ItemRow[]>(supabase.from('list_items').select('id, list, title, done, details, updated_at').order('created_at', { ascending: false }).limit(1000))
  return rows.reverse().map(({ updated_at, ...i }) => ({ ...i, updatedAt: updated_at }))
}
/**
 * Saves a note and returns its new date. With `seen`, the date it had when it was opened,
 * it refuses to write over what changed in the meantime.
 */
export async function saveItem({ updatedAt: _, ...item }: ListItem, seen?: string): Promise<string> {
  const table = supabase.from('list_items')
  const rows = await ask<{ updated_at: string }[]>(
    seen ? table.update(item).eq('id', item.id).eq('updated_at', seen).select('updated_at') : table.upsert(item).select('updated_at'),
  )
  if (!rows.length) throw new DataError('conflict', 'conflict')
  return rows[0].updated_at
}
/** Only the tick, whatever else changed in it. */
export async function tickItem(id: string, done: boolean): Promise<string> {
  const rows = await ask<{ updated_at: string }[]>(supabase.from('list_items').update({ done }).eq('id', id).select('updated_at'))
  if (!rows.length) throw new DataError('conflict', 'conflict')
  return rows[0].updated_at
}
export async function removeItem(id: string): Promise<void> {
  await ask(supabase.from('list_items').delete().eq('id', id))
}
