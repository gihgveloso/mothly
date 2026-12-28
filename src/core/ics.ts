import ICAL from 'ical.js'
import { addDays, localDate, localTime } from './date'
import type { Change, Life, Task } from './types'

const MOST = 1000
/** An all-day event longer than this is probably a term or a holiday season, not something for each day. */
const MOST_DAYS = 14

export interface Calendar {
  tasks: Task[]
  /** Events that were cancelled, or that didn't fit. */
  left: number
}

export class CalendarError extends Error {}

/** The events between two dates, one task for each day they happen, on the clock of this device. */
export function readIcs(text: string, from: string, to: string, newId: () => string): Calendar {
  let root: ICAL.Component
  try {
    root = new ICAL.Component(ICAL.parse(text))
    if (root.name !== 'vcalendar') throw new Error('not a calendar')
  } catch {
    throw new CalendarError('not a calendar')
  }
  for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone)

  const found = new Map<string, Task>()
  let left = 0
  const add = (uid: string, title: string, start: ICAL.Time, end: ICAL.Time) => {
    const days: { date: string; time: string | null }[] = []
    let durationMin = 30
    if (start.isDate) {
      const first = start.toString()
      const length = Math.max(1, Math.round(end.subtractDate(start).toSeconds() / 86_400))
      if (length > MOST_DAYS) return false
      for (let i = 0; i < length; i++) days.push({ date: addDays(first, i), time: null })
    } else {
      const at = start.toJSDate()
      days.push({ date: localDate(at), time: localTime(at) })
      durationMin = Math.min(1440, Math.max(1, Math.round((end.toJSDate().getTime() - at.getTime()) / 60_000) || 30))
    }
    let fits = true
    for (const { date, time } of days) {
      if (date < from || date > to) continue
      // The same event twice in one day, at different times.
      const source = found.has(`${uid}@${date}`) ? `${uid}#${time}` : uid
      if (found.size >= MOST) fits = false
      else {
        found.set(`${source}@${date}`, {
          id: newId(), date, title: title.slice(0, 200), time, durationMin, kind: 'fixed', windowStart: null, windowEnd: null,
          done: false, routineId: null, life: null, seriesId: null, sourceUid: source.slice(-400), goalId: null, remindMin: null,
        })
      }
    }
    return fits
  }

  const parts = root.getAllSubcomponents('vevent')
  // One changed occurrence comes as an event of its own, tied to the main one.
  const isChange = (e: ICAL.Component) => e.hasProperty('recurrence-id')
  const mains = new Set(parts.filter((e) => !isChange(e)).map((e) => String(e.getFirstPropertyValue('uid'))))
  for (const part of parts) {
    try {
      const event = new ICAL.Event(part)
      const cancelled = String(part.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED'
      if (isChange(part) && mains.has(event.uid)) continue
      if (cancelled || !event.startDate) {
        left++
        continue
      }
      const uid = event.uid || `${event.summary}-${event.startDate.toString()}`
      const title = event.summary?.trim() || 'Untitled event'
      let fits = true
      if (event.isRecurring()) {
        for (const other of parts) if (isChange(other) && other.getFirstPropertyValue('uid') === event.uid) event.relateException(new ICAL.Event(other))
        const each = event.iterator()
        for (let next = each.next(), n = 0; next && n < 5000; next = each.next(), n++) {
          if (next.toString().slice(0, 10) > addDays(to, 1)) break
          const { item, startDate, endDate } = event.getOccurrenceDetails(next)
          if (String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') continue
          fits = add(uid, item.summary?.trim() || title, startDate, endDate) && fits
        }
      } else fits = add(uid, title, event.startDate, event.endDate)
      if (!fits) left++
    } catch {
      left++
    }
  }
  return { tasks: [...found.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')), left }
}

/** What importing changes: new events come in, changed ones are brought up to date, and the rest stays. */
export function planImport(existing: Task[], incoming: Task[], life: Life | null): Change[] {
  const key = (t: Task) => `${t.sourceUid}@${t.date}`
  const here = new Map(existing.map((t) => [key(t), t]))
  const once = (all: Task[], uid: string | null) => all.filter((t) => t.sourceUid === uid).length === 1
  const changes: Change[] = []
  for (const t of incoming) {
    // An event that happens once and is now on another day moves there.
    const old = here.get(key(t)) ?? (once(incoming, t.sourceUid) && once(existing, t.sourceUid) ? existing.find((x) => x.sourceUid === t.sourceUid) : undefined)
    if (!old) changes.push({ table: 'tasks', before: null, after: { ...t, life } })
    else if (old.date !== t.date || old.title !== t.title || old.time !== t.time || old.durationMin !== t.durationMin) {
      changes.push({ table: 'tasks', before: old, after: { ...old, date: t.date, title: t.title, time: t.time, durationMin: t.durationMin } })
    }
  }
  return changes
}
