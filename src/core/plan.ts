import { applyActions, applyChanges } from './apply'
import { localTime, toMinutes, toTime } from './date'
import type { Action, Change, DayState, Task } from './types'

const QUARTER = 15
/** Nothing is planned to end after this. */
const LATEST = 22 * 60 + 30

const flexible = (t: Task) => t.kind === 'flexible' && !t.done
const start = (t: Task) => toMinutes(t.time!)
const end = (t: Task) => start(t) + t.durationMin
const inOrder = (a: Task, b: Task) => (a.time ?? '99').localeCompare(b.time ?? '99') || b.durationMin - a.durationMin

/** Flexible tasks with no time, or whose time has gone by. */
export const needsTime = (state: DayState, now: Date) => {
  const nowMin = toMinutes(localTime(now))
  return state.tasks.filter((t) => flexible(t) && (t.time === null || end(t) <= nowMin)).sort(inOrder)
}

/** Naming each task helps the AI not to forget one. */
export function planSentence(state: DayState, now: Date): string {
  const missing = needsTime(state, now).map((t) => `${t.title} (${t.durationMin} min)`)
  return [
    'Plan the rest of my day from now on, around what stays put.',
    missing.length > 0 && `Every one of these needs a new time today: ${missing.join(', ')}.`,
  ].filter(Boolean).join(' ')
}

/** The AI's plan, checked: only flexible tasks move, nothing overlaps or is in the past, and nothing is forgotten. */
export function planDay(state: DayState, actions: Action[], now: Date, newId: () => string): Change[] {
  const nowMin = toMinutes(localTime(now))
  const movable = new Set(state.tasks.filter(flexible).map((t) => t.id))
  const wanted = actions.filter((a) => a.type === 'move_task' && movable.has(a.taskId) && a.date === state.date && a.time !== null)
  const suggested = applyChanges(state, applyActions(state, wanted, now, newId).changes)

  const busy = suggested.tasks.filter((t) => t.time !== null && !t.done && !flexible(t)).map((t) => ({ from: start(t), to: end(t) }))
  const clash = (from: number, to: number) => busy.find((b) => from < b.to && b.from < to)
  const inWindow = (t: Task, from: number) =>
    (!t.windowStart || from >= toMinutes(t.windowStart)) && (!t.windowEnd || from + t.durationMin <= toMinutes(t.windowEnd))

  const left: Task[] = []
  for (const t of suggested.tasks.filter(flexible).sort(inOrder)) {
    const same = t.time !== null && t.time === state.tasks.find((o) => o.id === t.id)?.time
    // Something already under way stays; a new time has to be ahead.
    const ahead = t.time !== null && (same ? end(t) > nowMin : start(t) >= nowMin)
    if (ahead && !clash(start(t), end(t)) && (same || inWindow(t, start(t)))) busy.push({ from: start(t), to: end(t) })
    else left.push(t)
  }

  const times = new Map(suggested.tasks.map((t) => [t.id, t.time]))
  for (const t of left) {
    let from = Math.max(Math.ceil(nowMin / QUARTER) * QUARTER, t.windowStart ? toMinutes(t.windowStart) : 0)
    for (let other = clash(from, from + t.durationMin); other; other = clash(from, from + t.durationMin)) {
      from = Math.ceil(other.to / QUARTER) * QUARTER
    }
    if (from + t.durationMin > LATEST || !inWindow(t, from)) {
      times.set(t.id, state.tasks.find((o) => o.id === t.id)!.time)
      continue
    }
    busy.push({ from, to: from + t.durationMin })
    times.set(t.id, toTime(from))
  }
  return state.tasks.flatMap((t): Change[] => {
    const time = times.get(t.id) ?? null
    return time === t.time ? [] : [{ table: 'tasks', before: t, after: { ...t, time } }]
  })
}
