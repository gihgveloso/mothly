import { addDays, parseDate } from './date'
import type { Change, Routine, Series, Task } from './types'

/** 1 is Monday and 7 is Sunday, like in the database. */
export const weekdayOf = (date: string) => ((parseDate(date).getDay() + 6) % 7) + 1

const lastDay = (year: number, month: number) => new Date(year, month + 1, 0).getDate()

/** The same rule as occurs_on in the database: the 31st, or 29 February, falls on the last day of a shorter month. */
export function occursOn(s: Series, date: string): boolean {
  if (date < s.startsOn || (s.endsOn && date > s.endsOn)) return false
  if (s.every === 'week') return s.weekdays.includes(weekdayOf(date))
  const day = parseDate(date)
  const start = parseDate(s.startsOn)
  if (s.every === 'year' && day.getMonth() !== start.getMonth()) return false
  return day.getDate() === Math.min(start.getDate(), lastDay(day.getFullYear(), day.getMonth()))
}

export interface Range {
  tasks: Task[]
  series: Series[]
  skips: { seriesId: string; date: string }[]
  routines: Routine[]
  routineSkips: { routineId: string; date: string }[]
}

/** One thing on the calendar. A virtual one repeats and was not written down for that day yet. */
export interface Item {
  task: Task
  virtual: boolean
  series: Series | null
}

/** What a repetition or a routine puts on a day. Its id says that it is not written down yet. */
const planned = (s: Series | Routine, date: string): Task => ({
  id: `${s.id}:${date}`, date, title: s.title, time: s.time, durationMin: s.durationMin, kind: s.kind, windowStart: null, windowEnd: null,
  done: false, sourceUid: null, goalId: null, remindMin: s.remindMin,
  ...('every' in s ? { life: s.life, seriesId: s.id, routineId: null } : { life: null, seriesId: null, routineId: s.id }),
})
export const isPlanned = (t: Task) => t.id.includes(':')

const inOrder = (a: Item, b: Item) => (a.task.time ?? '99').localeCompare(b.task.time ?? '99') || a.task.title.localeCompare(b.task.title)

/** Routines only show ahead of today: a day that began already has its own copies. */
export function daysOf({ tasks, series, skips, routines, routineSkips }: Range, from: string, to: string, today: string): { date: string; items: Item[] }[] {
  const byId = new Map(series.map((s) => [s.id, s]))
  const taken = new Set([
    ...skips.map((k) => `${k.seriesId}:${k.date}`), ...routineSkips.map((k) => `${k.routineId}:${k.date}`),
    ...tasks.map((t) => `${t.seriesId ?? t.routineId}:${t.date}`),
  ])
  const days: { date: string; items: Item[] }[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const written = tasks.filter((t) => t.date === date).map((task) => ({ task, virtual: false, series: byId.get(task.seriesId ?? '') ?? null }))
    const ahead = series
      .filter((s) => occursOn(s, date) && !taken.has(`${s.id}:${date}`))
      .map((s): Item => ({ task: planned(s, date), virtual: true, series: s }))
    const usual = date <= today ? [] : routines
      .filter((r) => r.weekdays.includes(weekdayOf(date)) && !taken.has(`${r.id}:${date}`))
      .map((r): Item => ({ task: planned(r, date), virtual: true, series: null }))
    days.push({ date, items: [...written, ...ahead, ...usual].sort(inOrder) })
  }
  return days
}

/** The range as it will be once the changes are saved, to show them at once. */
export function applyToRange(range: Range, changes: Change[]): Range {
  const swap = <T extends { id: string }>(all: T[], before: T | null, after: T | null) => {
    const others = all.filter((x) => x.id !== (after ?? before)?.id)
    return after ? [...others, after] : others
  }
  return changes.reduce<Range>((r, c) => {
    if (c.table === 'series') return { ...r, series: swap(r.series, c.before, c.after) }
    if (c.table !== 'tasks') return r
    const { before, after } = c
    const left = before && (!after || after.date !== before.date) ? before : null
    const isBack = (id: string, date: string) => after?.date === date && (after.seriesId === id || after.routineId === id)
    return {
      ...r,
      tasks: swap(r.tasks, before, after),
      skips: [...r.skips.filter((k) => !isBack(k.seriesId, k.date)), ...(left?.seriesId ? [{ seriesId: left.seriesId, date: left.date }] : [])],
      routineSkips: [...r.routineSkips.filter((k) => !isBack(k.routineId, k.date)), ...(left?.routineId ? [{ routineId: left.routineId, date: left.date }] : [])],
    }
  }, range)
}

export type Repeat = Pick<Series, 'every' | 'weekdays' | 'endsOn' | 'birthday'>
export type Scope = 'one' | 'next'
/** What to save, and what takes it back. */
export interface Plan {
  changes: Change[]
  undo: Change[]
}

/** The changes that take these back, the last one first. */
export const backwards = (changes: Change[]): Change[] => [...changes].reverse().map((c) => ({ ...c, before: c.after, after: c.before }) as Change)

/** Writes a virtual occurrence down, so that it can be changed on its own. */
function writeDown(item: Item, newId: () => string): { task: Task; first: Change[] } {
  if (!item.virtual) return { task: item.task, first: [] }
  const task = { ...item.task, id: newId() }
  return { task, first: [{ table: 'tasks', before: null, after: task }] }
}

/** The same for a list of changes made on a day: what is only planned is written first, and the changes follow it. */
export function writeFirst(changes: Change[], newId: () => string): { first: Change[]; changes: Change[] } {
  const ids = new Map<string, string>()
  const first: Change[] = []
  const real = (t: Task | null) => t && { ...t, id: ids.get(t.id) ?? t.id }
  const mapped = changes.map((c): Change => {
    if (c.table !== 'tasks') return c
    if (c.before && isPlanned(c.before) && !ids.has(c.before.id)) {
      ids.set(c.before.id, newId())
      first.push({ table: 'tasks', before: null, after: real(c.before) })
    }
    return { table: 'tasks', before: real(c.before), after: real(c.after) }
  })
  return { first, changes: mapped }
}

const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function daysInWords(weekdays: number[]): string {
  const days = [...weekdays].sort()
  if (days.length === 7) return 'Every day'
  if (days.join() === '1,2,3,4,5') return 'Weekdays'
  if (days.join() === '6,7') return 'Weekends'
  const names = days.map((d) => SHORT[d - 1])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '')
}

export function repeatInWords(r: Pick<Series, 'every' | 'weekdays'>): string {
  if (r.every !== 'week') return r.every === 'month' ? 'Every month' : 'Every year'
  const days = daysInWords(r.weekdays)
  return r.weekdays.length === 7 || r.weekdays.join() === '1,2,3,4,5' || r.weekdays.join() === '6,7' ? days : `Every ${days}`
}

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b)

/** Up to the day before; a series that would have no day left goes away. */
const endBefore = (s: Series, date: string): Change =>
  date <= s.startsOn ? { table: 'series', before: s, after: null } : { table: 'series', before: s, after: { ...s, endsOn: addDays(date, -1) } }

interface Saving {
  /** What was opened, or null for something new. */
  item: Item | null
  after: Task
  repeat: Repeat | null
  /** Only asked about something that repeats. */
  scope?: Scope
  today: string
  newId: () => string
}

export function planSave({ item, after, repeat, scope = 'next', today, newId }: Saving): Plan {
  const whole = (changes: Change[], first: Change[] = []): Plan => ({ changes: [...first, ...changes], undo: backwards(changes) })
  const old = item?.series ?? null
  const seriesFrom = (r: Repeat, id: string): Series => ({
    ...r, id, title: after.title, time: after.time, durationMin: after.durationMin, kind: after.kind, life: after.life, startsOn: after.date, remindMin: after.remindMin,
  })

  const routine = item?.task.routineId ?? null
  if (item && ((old && scope === 'one') || routine)) {
    const { task, first } = writeDown(item, newId)
    const stays = after.date === task.date
    const next = { ...after, id: task.id, seriesId: stays ? (old?.id ?? null) : null, routineId: stays ? routine : null }
    return whole(same(task, next) ? [] : [{ table: 'tasks', before: task, after: next }], first)
  }

  const changes: Change[] = []
  let series: Series | null = null
  if (repeat && old && item && item.task.date <= old.startsOn) {
    series = seriesFrom(repeat, old.id)
    if (!same(old, series)) changes.push({ table: 'series', before: old, after: series })
  } else {
    if (old && item) changes.push(endBefore(old, item.task.date))
    if (repeat) {
      series = seriesFrom(repeat, newId())
      changes.push({ table: 'series', before: null, after: series })
    }
  }

  const task = { ...after, seriesId: series && occursOn(series, after.date) ? series.id : null }
  if (item && !item.virtual) {
    if (!same(item.task, task)) changes.push({ table: 'tasks', before: item.task, after: task })
  } else if (!series || (task.seriesId && after.date === today)) {
    // A series shows by itself on the other days; today has already begun.
    changes.push({ table: 'tasks', before: null, after: item ? { ...task, id: newId() } : task })
  }
  return whole(changes)
}

interface Deleting {
  item: Item
  scope?: Scope
  /** Other tasks at hand, to take away the ones of the same series that are ahead. */
  known: Task[]
  newId: () => string
}

export function planDelete({ item, scope = 'one', known, newId }: Deleting): Plan {
  const { series } = item
  if (series && scope === 'next') {
    const ahead = [...known.filter((t) => t.seriesId === series.id && t.date > item.task.date && !t.done), ...(item.virtual ? [] : [item.task])]
    const changes: Change[] = [...ahead.map((before): Change => ({ table: 'tasks', before, after: null })), endBefore(series, item.task.date)]
    return { changes, undo: backwards(changes) }
  }
  const { task, first } = writeDown(item, newId)
  const gone: Change[] = [{ table: 'tasks', before: task, after: null }]
  return { changes: [...first, ...gone], undo: backwards(gone) }
}

export interface Placed {
  item: Item
  from: number
  to: number
  /** Things at the same time sit side by side. */
  lane: number
  lanes: number
}

/** Where each timed item goes in the column of its day, in minutes. */
export function placed(items: Item[]): Placed[] {
  const timed = items.filter((i) => i.task.time).map((item) => {
    const [h, m] = item.task.time!.split(':').map(Number)
    const from = h * 60 + m
    // Very short things still need room for their name.
    return { item, from, to: Math.min(1440, from + Math.max(item.task.durationMin, 30)), lane: 0, lanes: 1 }
  }).sort((a, b) => a.from - b.from || b.to - a.to)
  let group: Placed[] = []
  let end = 0
  const close = () => {
    const lanes = Math.max(0, ...group.map((p) => p.lane + 1))
    for (const p of group) p.lanes = lanes
    group = []
  }
  for (const p of timed) {
    if (p.from >= end) close()
    const busy = new Set(group.filter((g) => g.to > p.from).map((g) => g.lane))
    while (busy.has(p.lane)) p.lane++
    group.push(p)
    end = Math.max(group.length === 1 ? 0 : end, p.to)
  }
  close()
  return timed
}
