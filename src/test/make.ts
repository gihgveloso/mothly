import type { DayLog, DayState, Task } from '../core/types'

export const DAY = '2026-12-28'
export const NEXT = '2026-12-29'

export const task = (over: Partial<Task> & { id: string }): Task => ({
  date: DAY,
  title: over.id,
  time: null,
  durationMin: 30,
  kind: 'flexible',
  windowStart: null,
  windowEnd: null,
  done: false,
  routineId: null,
  ...over,
})

export const log = (over: Partial<DayLog> = {}): DayLog => ({
  date: DAY,
  waterGlasses: 0,
  sleepMin: null,
  mood: null,
  minimum: false,
  ...over,
})

export const day = (tasks: Task[] = [], over: Partial<DayLog> = {}): DayState => ({ date: DAY, tasks, log: log(over) })

/** A moment of the test day on the device clock. */
export const at = (time: string) => new Date(`${DAY}T${time}:00`)

export function ids() {
  let n = 0
  return () => `new-${++n}`
}
