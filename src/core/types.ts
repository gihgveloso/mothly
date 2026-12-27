export const MOODS = ['stormy', 'rainy', 'cloudy', 'partly', 'sunny'] as const
export type Mood = (typeof MOODS)[number]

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
}

export interface DayLog {
  date: string
  waterGlasses: number
  sleepMin: number | null
  mood: Mood | null
  minimum: boolean
}

export interface DayState {
  date: string
  tasks: Task[]
  log: DayLog
}

export type Change =
  | { table: 'tasks'; before: Task | null; after: Task | null }
  | { table: 'day_logs'; before: DayLog; after: DayLog }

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
    }
  | { type: 'move_task'; taskId: string; date: string; time: string | null }
  | { type: 'add_water'; glasses: number }
  | { type: 'log_sleep'; minutes: number }
  | { type: 'set_mood'; mood: Mood }
  | { type: 'shift_day'; delayMin: number }
  | { type: 'minimum_day' }
