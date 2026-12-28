import { ALL_DAYS, noExtras, type Book, type DayLog, type DayState, type Extras, type Goal, type ListItem, type Routine, type Series, type Task } from '../core/types'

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
  life: null,
  seriesId: null,
  sourceUid: null,
  goalId: null,
  remindMin: null,
  ...over,
})

export const series = (over: Partial<Series> = {}): Series => ({
  id: 's', title: 'Pilates', time: '09:00', durationMin: 60, kind: 'flexible', life: 'sport',
  every: 'week', weekdays: [1], startsOn: DAY, endsOn: null, birthday: false, remindMin: null, ...over,
})

export const routine = (over: Partial<Routine> = {}): Routine => ({
  id: 'r', title: 'Remédio', time: '08:00', durationMin: 5, kind: 'fixed', weekdays: ALL_DAYS, anchor: null, remindMin: null, ...over,
})

export const book = (over: Partial<Book> = {}): Book => ({ id: 'b', title: 'Duna', author: '', pages: 300, page: 40, shelf: 'reading', finishedOn: null, ...over })
export const goal = (over: Partial<Goal> = {}): Goal => ({ id: 'g', title: 'Run 10k', why: '', ifText: '', thenText: '', year: 2027, step: '', doneOn: null, ...over })
export const item = (over: Partial<ListItem> = {}): ListItem => ({ id: 'i', list: 'Inbox', title: 'Ovos', done: false, details: '', updatedAt: '2026-12-20T10:00:00Z', ...over })

export const log = (over: Partial<DayLog> = {}): DayLog => ({
  date: DAY,
  waterGlasses: 0,
  sleepMin: null,
  mood: null,
  minimum: false,
  ...over,
})

export const extras = (over: Partial<Extras> = {}): Extras => ({ ...noExtras(DAY), ...over })

export const day = (tasks: Task[] = [], over: Partial<DayLog> = {}, more: Partial<Extras> = {}): DayState => ({ date: DAY, tasks, log: log(over), extras: extras(more) })

/** A moment of the test day on the device clock. */
export const at = (time: string) => new Date(`${DAY}T${time}:00`)

export function ids() {
  let n = 0
  return () => `new-${++n}`
}
