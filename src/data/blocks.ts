import { DEFAULTS, readSettings, type Settings } from '../core/blocks'
import type { Mood } from '../core/types'
import { DataError, toDataError } from './errors'
import { supabase } from './supabase'

export interface Extras {
  date: string
  steps: number
  pages: number
  workout: boolean
  /** Which side quest is on the card, when it isn't the one of the day. */
  quest: number | null
  questDone: boolean
}
export const noExtras = (date: string): Extras => ({ date, steps: 0, pages: 0, workout: false, quest: null, questDone: false })

export interface Goal {
  id: string
  title: string
  why: string
  ifText: string
  thenText: string
}
export interface ListItem {
  id: string
  list: string
  title: string
  done: boolean
}
export interface DayGlance {
  date: string
  water: number
  sleep: number | null
  mood: Mood | null
  tasks: number
  open: number
}

type Reply = { data: unknown; error: { message: string; code?: string } | null }
async function ask<T>(request: PromiseLike<Reply>): Promise<T> {
  if (globalThis.navigator?.onLine === false) throw new DataError('offline', 'offline')
  const { data, error } = await request
  if (error) throw toDataError(error)
  return data as T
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
export async function saveExtras({ questDone, ...extras }: Extras): Promise<void> {
  await ask(supabase.from('day_extras').upsert({ ...extras, quest_done: questDone }, { onConflict: 'user_id,date' }))
}

export async function loadGoals(): Promise<Goal[]> {
  const rows = await ask<{ id: string; title: string; why: string; if_text: string; then_text: string }[]>(
    supabase.from('goals').select('id, title, why, if_text, then_text').order('created_at'),
  )
  return rows.map((g) => ({ id: g.id, title: g.title, why: g.why, ifText: g.if_text, thenText: g.then_text }))
}
export async function saveGoal(g: Goal): Promise<void> {
  await ask(supabase.from('goals').upsert({ id: g.id, title: g.title, why: g.why, if_text: g.ifText, then_text: g.thenText }))
}
export async function removeGoal(id: string): Promise<void> {
  await ask(supabase.from('goals').delete().eq('id', id))
}

export const loadItems = () => ask<ListItem[]>(supabase.from('list_items').select('id, list, title, done').order('created_at'))
export async function saveItem(item: ListItem): Promise<void> {
  await ask(supabase.from('list_items').upsert({ ...item }))
}
export async function removeItem(id: string): Promise<void> {
  await ask(supabase.from('list_items').delete().eq('id', id))
}
