import { minimumDay, shiftDay } from './rules'
import { planSave, weekdayOf } from './series'
import { LONGEST_BOOK, MOST_PAGES, MOST_STEPS, type Action, type Book, type Change, type DayLog, type DayState, type Extras, type Task } from './types'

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

const sameExtras = (a: Extras, b: Extras) =>
  a.pages === b.pages && a.steps === b.steps && a.workout === b.workout && a.quest === b.quest && a.questDone === b.questDone

/** The same merge the database does: pages and steps move by the difference, other fields only if they changed. */
function mergeExtras(current: Extras, before: Extras, after: Extras): Extras {
  return {
    date: current.date,
    pages: clamp(current.pages + after.pages - before.pages, 0, MOST_PAGES),
    steps: clamp(current.steps + after.steps - before.steps, 0, MOST_STEPS),
    workout: after.workout === before.workout ? current.workout : after.workout,
    quest: after.quest === before.quest ? current.quest : after.quest,
    questDone: after.questDone === before.questDone ? current.questDone : after.questDone,
  }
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
    if (change.table === 'day_extras') {
      return change.after.date === s.date ? { ...s, extras: mergeExtras(s.extras, change.before, change.after) } : s
    }
    if (change.table === 'list_items' || change.table === 'series' || change.table === 'books') return s
    const { before, after } = change
    const id = (after ?? before)?.id
    const stays = after !== null && after.date === s.date
    const known = s.tasks.some((t) => t.id === id)
    if (stays && known) return { ...s, tasks: s.tasks.map((t) => (t.id === id ? after : t)) }
    // Written down at last, it takes the place of the one that was only planned.
    if (stays) return { ...s, tasks: [...s.tasks.filter((t) => t.id !== `${after.routineId ?? after.seriesId}:${after.date}`), after] }
    return known ? { ...s, tasks: s.tasks.filter((t) => t.id !== id) } : s
  }, state)
}

/** A book at another page, never before the first nor after the last. */
export const atPage = (book: Book, page: number): Book => ({ ...book, page: clamp(Math.round(page), 0, book.pages ?? LONGEST_BOOK) })

/** The changes for one action, or null when it cannot be done. */
function changesFor(state: DayState, action: Action, now: Date, newId: () => string, books: Book[]): Change[] | null {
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
  const editExtras = (edit: Partial<Extras>): Change[] => {
    const after = { ...state.extras, ...edit }
    return sameExtras(state.extras, after) ? [] : [{ table: 'day_extras', before: state.extras, after }]
  }

  const turnTo = (book: Book | undefined, page: number): Change[] => {
    if (!book) return []
    const after = atPage(book, page)
    return after.page === book.page ? [] : [{ table: 'books', before: book, after }]
  }
  const addPages = (pages: number) => editExtras({ pages: clamp(state.extras.pages + pages, 0, MOST_PAGES) })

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
        ...(action.date !== state.date && { routineId: null, seriesId: null }),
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
        life: action.life ?? null,
        seriesId: null,
        sourceUid: null,
        goalId: null,
        remindMin: null,
      }
      if (action.repeat) {
        const weekdays = action.repeat.every === 'week' && !action.repeat.weekdays.length ? [weekdayOf(after.date)] : action.repeat.weekdays
        const repeat = { every: action.repeat.every, weekdays, endsOn: null, birthday: false }
        return planSave({ item: null, after, repeat, today: state.date, newId }).changes
      }
      return [{ table: 'tasks', before: null, after }]
    }
    case 'add_water':
      return editLog({ waterGlasses: Math.max(0, state.log.waterGlasses + Math.round(action.glasses)) })
    case 'add_pages': {
      const pages = Math.round(action.pages)
      const open = books.filter((b) => b.shelf === 'reading')
      const book = action.bookId === undefined ? (open.length === 1 ? open[0] : undefined) : open.find((b) => b.id === action.bookId)
      return [...addPages(pages), ...turnTo(book, (book?.page ?? 0) + pages)]
    }
    case 'reach_page': {
      const book = books.find((b) => b.id === action.bookId)
      return book ? [...addPages(atPage(book, action.page).page - book.page), ...turnTo(book, action.page)] : null
    }
    case 'log_steps':
      return editExtras({ steps: clamp(Math.round(action.steps), 0, MOST_STEPS) })
    case 'add_item': {
      const title = action.title.trim()
      return title ? [{ table: 'list_items', before: null, after: { id: newId(), list: action.list, title, done: false, details: '', updatedAt: '' } }] : null
    }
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
  /** The shelf, for what is said about pages. */
  books: Book[] = [],
): { changes: Change[]; skipped: Action[] } {
  const changes: Change[] = []
  const skipped: Action[] = []
  let current = state
  let shelf = books
  for (const action of actions) {
    const next = changesFor(current, action, now, newId, shelf)
    if (next === null) skipped.push(action)
    else {
      changes.push(...next)
      current = applyChanges(current, next)
      shelf = shelf.map((b) => next.flatMap((c) => (c.table === 'books' && c.after.id === b.id ? [c.after] : []))[0] ?? b)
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

  if (change.table === 'day_extras') {
    const { before, after } = change
    const now = state.extras
    const restored: Extras = {
      date: now.date,
      pages: clamp(now.pages - (after.pages - before.pages), 0, MOST_PAGES),
      steps: clamp(now.steps - (after.steps - before.steps), 0, MOST_STEPS),
      workout: now.workout === after.workout ? before.workout : now.workout,
      quest: now.quest === after.quest ? before.quest : now.quest,
      questDone: now.questDone === after.questDone ? before.questDone : now.questDone,
    }
    return sameExtras(now, restored) ? null : { table: 'day_extras', before: now, after: restored }
  }
  // The lists are not in `state`, so the database checks the item when saving.
  if (change.table === 'list_items') {
    return change.after ? { table: 'list_items', before: change.after, after: null } : { table: 'list_items', before: null, after: change.before }
  }

  if (change.table === 'books') return { table: 'books', before: change.after, after: change.before }
  if (change.table === 'series') return { table: 'series', before: change.after, after: change.before }

  const { before, after } = change
  const now = state.tasks.find((t) => t.id === (after ?? before)?.id)
  if (!after) return now ? null : { table: 'tasks', before: null, after: before }
  if (now) return sameTask(now, after) ? { table: 'tasks', before: now, after: before } : null
  return after.date === state.date ? null : { table: 'tasks', before: after, after: before }
}
