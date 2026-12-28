import type { MealTimes, Routine } from './types'

/** The routines that change when these are the times of the meals. The ones with a time of their own stay. */
export const atMeals = (routines: Routine[], meals: MealTimes): Routine[] =>
  routines.flatMap((r) => (r.anchor && r.time !== meals[r.anchor] ? [{ ...r, time: meals[r.anchor] }] : []))
