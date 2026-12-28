import { addDays, localTime, toMinutes, toTime } from './date'
import type { Change, DayState, Task } from './types'

const DAY_END = 24 * 60
const KEEP_ON_MINIMUM = 3

type Timed = Task & { time: string }
const isTimed = (t: Task): t is Timed => t.time !== null
const isMovable = (t: Task) => t.kind === 'flexible' && !t.done

/** One-off tasks go to tomorrow. A daily routine just leaves today: tomorrow has its own copy. */
function leaveToday(task: Task): Change {
  const after = task.routineId ? null : { ...task, date: addDays(task.date, 1), seriesId: null }
  return { table: 'tasks', before: task, after }
}

export function shiftDay(state: DayState, delayMin: number, now: Date): Change[] {
  const nowMin = toMinutes(localTime(now))
  const busy = state.tasks
    .filter(isTimed)
    .filter((t) => t.kind === 'fixed' && !t.done)
    .map((t) => ({ start: toMinutes(t.time), end: toMinutes(t.time) + t.durationMin }))
  const queue = state.tasks
    .filter(isTimed)
    .filter(isMovable)
    .sort((a, b) => a.time.localeCompare(b.time))

  const changes: Change[] = []
  for (const task of queue) {
    let start = Math.max(toMinutes(task.time) + delayMin, nowMin)
    for (;;) {
      const clash = busy.find((b) => start < b.end && b.start < start + task.durationMin)
      if (!clash) break
      start = clash.end
    }
    const end = start + task.durationMin
    if (end > (task.windowEnd ? toMinutes(task.windowEnd) : DAY_END)) {
      changes.push(leaveToday(task))
      continue
    }
    busy.push({ start, end })
    const time = toTime(start)
    if (time !== task.time) changes.push({ table: 'tasks', before: task, after: { ...task, time } })
  }
  return changes
}

export function minimumDay(state: DayState, _now: Date): Change[] {
  const byLength = state.tasks
    .filter(isMovable)
    .sort((a, b) => a.durationMin - b.durationMin || (a.time ?? '99').localeCompare(b.time ?? '99'))
  const changes = byLength.slice(KEEP_ON_MINIMUM).map(leaveToday)
  if (!state.log.minimum) {
    changes.push({ table: 'day_logs', before: state.log, after: { ...state.log, minimum: true } })
  }
  return changes
}

/** What is still open and can wait goes to tomorrow; routines just stay behind, since tomorrow has its own. */
export const leaveTheRest = (state: DayState): Change[] => state.tasks.filter((t) => isMovable(t) && !t.routineId).map(leaveToday)

export function dayScore(state: DayState, waterGoal: number): number {
  const total = state.tasks.length
  const done = state.tasks.filter((t) => t.done).length
  const tasks = total ? (70 * done) / total : 0
  const water = 20 * Math.min(state.log.waterGlasses / waterGoal, 1)
  const sleep = state.log.sleepMin === null ? 0 : 10
  return Math.round(tasks + water + sleep)
}
