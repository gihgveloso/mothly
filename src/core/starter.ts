import { toMinutes, toTime } from './date'
import type { Change, Task } from './types'

interface Area {
  id: string
  label: string
  suggestion: { title: string; after: number; durationMin: number; kind: Task['kind'] }
}

/** Suggestions only: every name and time can be changed in the questions and in Me. */
export const FOCUS_AREAS: Area[] = [
  { id: 'health', label: 'Health', suggestion: { title: 'Take my meds', after: 30, durationMin: 5, kind: 'fixed' } },
  { id: 'movement', label: 'Movement', suggestion: { title: 'Stretch', after: 45, durationMin: 10, kind: 'flexible' } },
  { id: 'study', label: 'Study', suggestion: { title: 'Study block', after: 180, durationMin: 50, kind: 'flexible' } },
  { id: 'work', label: 'Work', suggestion: { title: 'Pick today’s one thing', after: 120, durationMin: 10, kind: 'flexible' } },
  { id: 'food', label: 'Food', suggestion: { title: 'Sit down for lunch', after: 330, durationMin: 40, kind: 'flexible' } },
  { id: 'home', label: 'Home', suggestion: { title: 'Tidy one corner', after: 660, durationMin: 15, kind: 'flexible' } },
  { id: 'rest', label: 'Rest', suggestion: { title: 'Wind down', after: 900, durationMin: 30, kind: 'flexible' } },
]

const LATEST = 23 * 60 + 30

export interface StarterRoutine {
  title: string
  time: string
  durationMin: number
  kind: Task['kind']
}

export function starterRoutines(focus: string[], dayStart: string): StarterRoutine[] {
  return FOCUS_AREAS.filter((a) => focus.includes(a.id)).map(({ suggestion: { title, after, durationMin, kind } }) => ({
    title,
    time: toTime(Math.min(toMinutes(dayStart) + after, LATEST)),
    durationMin,
    kind,
  }))
}

/** A routine created today also joins today; the database only copies routines when a day opens. */
export const joinDay = (r: { id: string; title: string; time: string | null; durationMin: number; kind: Task['kind'] }, date: string): Change => ({
  table: 'tasks',
  before: null,
  after: {
    id: crypto.randomUUID(), date, title: r.title, time: r.time, durationMin: r.durationMin, kind: r.kind,
    windowStart: null, windowEnd: null, done: false, routineId: r.id, life: null, seriesId: null, sourceUid: null, goalId: null,
  },
})
