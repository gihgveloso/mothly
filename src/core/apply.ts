import { minimumDay, shiftDay } from './rules'
import type { Action, Change, DayLog, DayState, Task } from './types'

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

function sameTask(a: Task, b: Task) {
  return (
    a.date === b.date && a.title === b.title && a.time === b.time && a.durationMin === b.durationMin &&
    a.kind === b.kind && a.windowStart === b.windowStart && a.windowEnd === b.windowEnd && a.done === b.done
  )
}

function sameLog(a: DayLog, b: DayLog) {
  return a.waterGlasses === b.waterGlasses && a.sleepMin === b.sleepMin && a.mood === b.mood && a.minimum === b.minimum
}

/** The same merge the database does: water moves by the difference, other fields only if they changed. */
function mergeLog(current: DayLog, before: DayLog, after: DayLog): DayLog {
  return {
    date: current.date,
    waterGlasses: Math.max(0, current.waterGlasses + after.waterGlasses - before.waterGlasses),
    sleepMin: after.sleepMin === before.sleepMin ? current.sleepMin : after.sleepMin,
    mood: after.mood === before.mood ? current.mood : after.mood,
    minimum: after.minimum === before.minimum ? current.minimum : after.minimum,
  }
}

export function applyChanges(state: DayState, changes: Change[]): DayState {
  return changes.reduce<DayState>((s, change) => {
    if (change.table === 'day_logs') {
      return change.after.date === s.date ? { ...s, log: mergeLog(s.log, change.before, change.after) } : s
    }
    const { before, after } = change
    const id = (after ?? before)?.id
    const stays = after !== null && after.date === s.date
    const known = s.tasks.some((t) => t.id === id)
    if (stays && known) return { ...s, tasks: s.tasks.map((t) => (t.id === id ? after : t)) }
    if (stays) return { ...s, tasks: [...s.tasks, after] }
    return known ? { ...s, tasks: s.tasks.filter((t) => t.id !== id) } : s
  }, state)
}

/** The changes for one action, or null when it cannot be done. */
function changesFor(state: DayState, action: Action, now: Date, newId: () => string): Change[] | null {
  const editTask = (id: string, edit: Partial<Task>): Change[] | null => {
    const before = state.tasks.find((t) => t.id === id)
    if (!before) return null
    const after = { ...before, ...edit }
    return sameTask(before, after) ? [] : [{ table: 'tasks', before, after }]
  }
  const editLog = (edit: Partial<DayLog>): Change[] => {
    const after = { ...state.log, ...edit }
    return sameLog(state.log, after) ? [] : [{ table: 'day_logs', before: state.log, after }]
  }

  switch (action.type) {
    case 'complete_task':
      return editTask(action.taskId, { done: true })
    case 'uncomplete_task':
      return editTask(action.taskId, { done: false })
    case 'move_task':
      return editTask(action.taskId, {
        date: action.date,
        time: action.time,
        // On another day it is a one-off: that day already gets its own copy of the routine.
        ...(action.date !== state.date && { routineId: null }),
      })
    case 'add_task': {
      const title = action.title.trim()
      if (!title) return null
      const after: Task = {
        id: newId(),
        date: action.date,
        title,
        time: action.time,
        durationMin: clamp(Math.round(action.durationMin), 1, 1440),
        kind: action.kind,
        windowStart: null,
        windowEnd: null,
        done: action.done ?? false,
        routineId: null,
      }
      return [{ table: 'tasks', before: null, after }]
    }
    case 'add_water':
      return editLog({ waterGlasses: Math.max(0, state.log.waterGlasses + Math.round(action.glasses)) })
    case 'log_sleep':
      return editLog({ sleepMin: clamp(Math.round(action.minutes), 0, 1440) })
    case 'set_mood':
      return editLog({ mood: action.mood })
    case 'shift_day':
      return shiftDay(state, clamp(Math.round(action.delayMin), 0, 1440), now)
    case 'minimum_day':
      return minimumDay(state, now)
  }
}

export function applyActions(
  state: DayState,
  actions: Action[],
  now: Date,
  newId: () => string,
): { changes: Change[]; skipped: Action[] } {
  const changes: Change[] = []
  const skipped: Action[] = []
  let current = state
  for (const action of actions) {
    const next = changesFor(current, action, now, newId)
    if (next === null) skipped.push(action)
    else {
      changes.push(...next)
      current = applyChanges(current, next)
    }
  }
  return { changes, skipped }
}

/**
 * The changes that take `changes` back, leaving alone whatever was edited since.
 * A task that went to another day is not in `state`, so the database checks that one when saving.
 */
export function undoChanges(state: DayState, changes: Change[]): Change[] {
  const undo: Change[] = []
  let current = state
  for (const change of [...changes].reverse()) {
    const back = reverse(current, change)
    if (!back) continue
    undo.push(back)
    current = applyChanges(current, [back])
  }
  return undo
}

function reverse(state: DayState, change: Change): Change | null {
  if (change.table === 'day_logs') {
    const { before, after } = change
    const now = state.log
    const restored: DayLog = {
      date: now.date,
      waterGlasses: Math.max(0, now.waterGlasses - (after.waterGlasses - before.waterGlasses)),
      sleepMin: now.sleepMin === after.sleepMin ? before.sleepMin : now.sleepMin,
      mood: now.mood === after.mood ? before.mood : now.mood,
      minimum: now.minimum === after.minimum ? before.minimum : now.minimum,
    }
    return sameLog(now, restored) ? null : { table: 'day_logs', before: now, after: restored }
  }

  const { before, after } = change
  const now = state.tasks.find((t) => t.id === (after ?? before)?.id)
  if (!after) return now ? null : { table: 'tasks', before: null, after: before }
  if (now) return sameTask(now, after) ? { table: 'tasks', before: now, after: before } : null
  return after.date === state.date ? null : { table: 'tasks', before: after, after: before }
}
