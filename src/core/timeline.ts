import { localTime, toMinutes } from './date'
import type { Task } from './types'

export type PartOfDay = 'Morning' | 'Afternoon' | 'Evening' | 'Any time'

export function partOf(time: string | null): PartOfDay {
  if (time === null) return 'Any time'
  if (time < '12:00') return 'Morning'
  return time < '18:00' ? 'Afternoon' : 'Evening'
}

const inOrder = (a: Task, b: Task) =>
  (a.time ?? '99').localeCompare(b.time ?? '99') || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)

export function groupTasks(tasks: Task[]): { name: PartOfDay; tasks: Task[] }[] {
  const sorted = [...tasks].sort(inOrder)
  return (['Morning', 'Afternoon', 'Evening', 'Any time'] as const)
    .map((name) => ({ name, tasks: sorted.filter((t) => partOf(t.time) === name) }))
    .filter((g) => g.tasks.length > 0)
}

/** What is happening now or comes next; failing that, something without a time. */
export function nextTask(tasks: Task[], now: Date): Task | null {
  const nowMin = toMinutes(localTime(now))
  const open = [...tasks].sort(inOrder).filter((t) => !t.done)
  return open.find((t) => t.time === null || toMinutes(t.time) + t.durationMin > nowMin) ?? null
}
