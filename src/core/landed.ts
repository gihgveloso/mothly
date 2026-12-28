import { addDays } from './date'
import { repeatInWords } from './series'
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
      // The line about the repetition already says it.
      if (!before && after?.seriesId && changes.some((c) => c.table === 'series' && !c.before && c.after?.id === after.seriesId)) return []
      if (!after) return [{ what: before?.title ?? '', where: 'Off today’s list' }]
      if (after.done && !before?.done) return [{ what: after.title, where: 'Done' }]
      if (before?.done && !after.done) return [{ what: after.title, where: 'Not done yet' }]
      return [{ what: after.title, where: when(after, today) }]
    }
    if (change.table === 'list_items') {
      return change.after ? [{ what: change.after.title, where: `In ${change.after.list}` }] : [{ what: change.before.title, where: `Off ${change.before.list}` }]
    }
    if (change.table === 'books') {
      const { before, after } = change
      if (after.shelf !== before.shelf) return [{ what: after.title, where: after.shelf === 'finished' ? 'Finished' : 'Back to your books' }]
      return [{ what: after.title, where: after.pages ? `Page ${after.page} of ${after.pages}` : `Page ${after.page}` }]
    }
    if (change.table === 'series') {
      const { before, after } = change
      return after && !before ? [{ what: after.title, where: after.time ? `${repeatInWords(after)} at ${after.time}` : repeatInWords(after) }] : []
    }
    const lines: Landed[] = []
    if (change.table === 'day_extras') {
      const { before, after } = change
      if (after.pages !== before.pages) lines.push({ what: 'Reading', where: `${count(after.pages, 'page')} today` })
      if (after.steps !== before.steps) lines.push({ what: 'Steps', where: `${after.steps.toLocaleString('en-US')} today` })
      return lines
    }
    const { before, after } = change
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
