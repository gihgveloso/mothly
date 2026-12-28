export const MOODS = ['stormy', 'rainy', 'cloudy', 'partly', 'sunny'] as const
export type Mood = (typeof MOODS)[number]

/** The parts of life, each with its colour in My week. */
export const LIVES = ['study', 'work', 'family', 'sport', 'home', 'me'] as const
export type Life = (typeof LIVES)[number]

/** Dates are YYYY-MM-DD and times are HH:mm, both on the device clock. */
export interface Task {
  id: string
  date: string
  title: string
  time: string | null
  durationMin: number
  kind: 'fixed' | 'flexible'
  windowStart: string | null
  windowEnd: string | null
  done: boolean
  routineId: string | null
  life: Life | null
  /** The repetition this one belongs to. */
  seriesId: string | null
  /** Where it came from, when it was imported from a calendar file. */
  sourceUid: string | null
}

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7]

/** Part of most days. 1 is Monday and 7 is Sunday. */
export interface Routine {
  id: string
  title: string
  time: string | null
  durationMin: number
  kind: Task['kind']
  weekdays: number[]
}

/** Something that repeats. It only becomes a task when its day begins, or when that day is changed. */
export interface Series {
  id: string
  title: string
  time: string | null
  durationMin: number
  kind: Task['kind']
  life: Life | null
  every: 'week' | 'month' | 'year'
  /** For every week: 1 is Monday and 7 is Sunday. */
  weekdays: number[]
  startsOn: string
  endsOn: string | null
  birthday: boolean
}

export interface DayLog {
  date: string
  waterGlasses: number
  sleepMin: number | null
  mood: Mood | null
  minimum: boolean
}

/** What the blocks count for a day. */
export interface Extras {
  date: string
  steps: number
  pages: number
  workout: boolean
  /** Which side quest is on the card, when it isn't the one of the day. */
  quest: number | null
  questDone: boolean
}
export const noExtras = (date: string): Extras => ({ date, steps: 0, pages: 0, workout: false, quest: null, questDone: false })
export const MOST_PAGES = 5000
export const MOST_STEPS = 200_000

export interface ListItem {
  id: string
  list: string
  title: string
  done: boolean
}

export interface DayState {
  date: string
  tasks: Task[]
  log: DayLog
  extras: Extras
}

export type Change =
  | { table: 'tasks'; before: Task | null; after: Task | null }
  | { table: 'day_logs'; before: DayLog; after: DayLog }
  | { table: 'day_extras'; before: Extras; after: Extras }
  | { table: 'series'; before: Series | null; after: Series | null }
  // The day doesn't hold the lists: these are only added and taken back.
  | { table: 'list_items'; before: null; after: ListItem }
  | { table: 'list_items'; before: ListItem; after: null }

export type Action =
  | { type: 'complete_task'; taskId: string }
  | { type: 'uncomplete_task'; taskId: string }
  | {
      type: 'add_task'
      title: string
      date: string
      time: string | null
      durationMin: number
      kind: Task['kind']
      done?: boolean
      life?: Life | null
      /** When it is not only once. */
      repeat?: { every: Series['every']; weekdays: number[] }
    }
  | { type: 'move_task'; taskId: string; date: string; time: string | null }
  | { type: 'add_water'; glasses: number }
  | { type: 'log_sleep'; minutes: number }
  | { type: 'set_mood'; mood: Mood }
  | { type: 'shift_day'; delayMin: number }
  | { type: 'minimum_day' }
  | { type: 'add_pages'; pages: number }
  | { type: 'log_steps'; steps: number }
  | { type: 'add_item'; list: string; title: string }
