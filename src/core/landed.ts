import { addDays } from './date'
import type { Change, Task } from './types'
import { MOOD_NAMES, count, dayAndMonth, duration, weekday } from './words'

export interface Landed {
  what: string
  where: string
}

function when(task: Task, today: string): string {
  const day =
    task.date === today
      ? 'Today'
      : task.date === addDays(today, 1)
        ? 'Tomorrow'
        : `${weekday(task.date)}, ${dayAndMonth(task.date)}`
  return task.time ? `${day} at ${task.time}` : `${day}, any time`
}

/** Where each change ended up, in words. */
export function landed(changes: Change[], today: string): Landed[] {
  return changes.flatMap((change): Landed[] => {
    if (change.table === 'tasks') {
      const { before, after } = change
      if (!after) return [{ what: before?.title ?? '', where: 'Off today’s list' }]
      if (after.done && !before?.done) return [{ what: after.title, where: 'Done' }]
      if (before?.done && !after.done) return [{ what: after.title, where: 'Not done yet' }]
      return [{ what: after.title, where: when(after, today) }]
    }
    const { before, after } = change
    const lines: Landed[] = []
    if (after.waterGlasses !== before.waterGlasses) {
      lines.push({ what: 'Water', where: `${count(after.waterGlasses, 'glass', 'glasses')} so far` })
    }
    if (after.sleepMin !== before.sleepMin && after.sleepMin !== null) {
      lines.push({ what: 'Sleep', where: duration(after.sleepMin) })
    }
    if (after.mood !== before.mood && after.mood) lines.push({ what: 'Weather inside', where: MOOD_NAMES[after.mood] })
    if (after.minimum && !before.minimum) lines.push({ what: 'Minimum day', where: 'On' })
    return lines
  })
}
