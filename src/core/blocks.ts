import { addDays, parseDate, toMinutes } from './date'
import { MEALS, type Meal, type MealTimes } from './types'

export const BLOCKS = {
  sleep: 'Sleep',
  water: 'Water',
  feel: 'How do you feel?',
  meds: 'Meds and supplements',
  move: 'Move my body',
  steps: 'Steps',
  lists: 'My lists',
  goals: 'Goals',
  reading: 'Reading',
  quest: 'Side quest',
  cycle: 'Cycle',
  stars: 'Your stars',
} as const
export type BlockId = keyof typeof BLOCKS

/** The lists everyone starts with. Another one begins with its first item. */
export const LISTS = ['Inbox', 'Groceries', 'Home', 'Ideas']
export const listNames = (items: { list: string }[]) => [...new Set([...LISTS, ...items.map((i) => i.list)])]

/** A daily routine can also show up inside one of these blocks. */
export type Area = 'meds' | 'move' | 'sleep'

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const
export type Sign = (typeof SIGNS)[number]
/** The trailing mark asks for the plain symbol instead of the emoji. */
export const glyph = (sign: Sign) => `${String.fromCodePoint(0x2648 + SIGNS.indexOf(sign))}\uFE0E`

export interface Settings {
  name: string
  order: BlockId[]
  hidden: BlockId[]
  rings: boolean
  stepGoal: number
  pageGoal: number
  workoutGoal: number
  sign: Sign | null
  /** Routine id to the block it also belongs to. */
  areas: Record<string, Area>
  /** What a routine can go with. */
  meals: MealTimes
}

/** The suggested page. Each row of three brings together blocks of about the same height. */
const SUGGESTED: BlockId[] = [
  'sleep', 'water', 'feel',
  'cycle', 'move', 'lists',
  'meds', 'steps', 'reading',
  'goals', 'quest', 'stars',
]
/** The first suggestion, before the rows. Whoever still has it never chose an order. */
const FIRST = Object.keys(BLOCKS).join()

export const DEFAULTS: Settings = {
  name: '',
  order: SUGGESTED,
  hidden: [],
  rings: true,
  stepGoal: 10000,
  pageGoal: 20,
  workoutGoal: 4,
  sign: null,
  areas: {},
  meals: { breakfast: '08:00', lunch: '12:30', dinner: '19:30', bed: '22:30' },
}

const isBlock = (id: unknown): id is BlockId => typeof id === 'string' && id in BLOCKS
const amount = (n: unknown, otherwise: number) => (typeof n === 'number' && n > 0 ? Math.round(n) : otherwise)

function readMeals(saved: unknown): MealTimes {
  const s = (saved ?? {}) as Partial<Record<Meal, unknown>>
  const at = (meal: Meal) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s[meal])) ? String(s[meal]) : DEFAULTS.meals[meal])
  return Object.fromEntries((Object.keys(MEALS) as Meal[]).map((m) => [m, at(m)])) as MealTimes
}

/** What was saved, made whole: unknown blocks leave and new ones come in at the end. */
export function readSettings(saved: unknown): Settings {
  const s = (saved ?? {}) as Partial<Record<keyof Settings, unknown>>
  const chosen = Array.isArray(s.order) && s.order.join() !== FIRST ? s.order : []
  const known = [...new Set(chosen.filter(isBlock))]
  return {
    name: typeof s.name === 'string' ? s.name : '',
    order: [...known, ...DEFAULTS.order.filter((id) => !known.includes(id))],
    hidden: (Array.isArray(s.hidden) ? s.hidden : []).filter(isBlock),
    rings: s.rings !== false,
    stepGoal: amount(s.stepGoal, DEFAULTS.stepGoal),
    pageGoal: amount(s.pageGoal, DEFAULTS.pageGoal),
    workoutGoal: amount(s.workoutGoal, DEFAULTS.workoutGoal),
    sign: SIGNS.find((x) => x === s.sign) ?? null,
    areas: s.areas && typeof s.areas === 'object' ? (s.areas as Settings['areas']) : {},
    meals: readMeals(s.meals),
  }
}

/** Out of six tracks, how many each block takes, so that the last row has no hole. */
export function spansFor(count: number, columns: number): number[] {
  const normal = 6 / columns
  const spans = Array.from({ length: count }, () => normal)
  const over = count % columns
  if (!over) return spans
  // One block alone at the end of rows of three borrows from the row before: two and two.
  const last = columns === 3 && over === 1 && count > 3 ? 4 : over
  return spans.fill(last === 1 ? 6 : 3, count - last)
}

export const swapped = <T,>(order: T[], a: T, b: T): T[] => order.map((id) => (id === a ? b : id === b ? a : id))

export function weekOf(date: string): string[] {
  const monday = addDays(date, -((parseDate(date).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** How the last logged days compare with the goal. Never a scolding word. */
export function level(days: number[], goal: number): string | null {
  if (!days.length) return null
  const share = days.reduce((a, b) => a + b, 0) / days.length / goal
  if (share >= 0.9) return 'Going steady'
  return share >= 0.5 ? 'Finding your rhythm' : 'Warming up'
}

export const sleptBetween = (bed: string, up: string) => (toMinutes(up) - toMinutes(bed) + 1440) % 1440

export type Energy = 'Low' | 'Okay' | 'Good'
export interface Cycle {
  start: string
  length: number
  period: number
  /** How the person said they felt, by date. */
  energy?: Record<string, Energy>
}

/** Day of the cycle, from 1, or null before it began. */
export function cycleDay(start: string, length: number, today: string): number | null {
  const days = Math.round((parseDate(today).getTime() - parseDate(start).getTime()) / 86_400_000)
  return days < 0 ? null : (days % length) + 1
}

/** A steady choice for a day: the same all day long, different on the next. */
export function pick(seed: string, from: number): number {
  let n = 7
  for (const letter of seed) n = (n * 31 + letter.charCodeAt(0)) >>> 0
  return ((n ^ (n >>> 13)) >>> 0) % from
}

export interface MoonPhase {
  name: 'New moon' | 'Waxing moon' | 'Full moon' | 'Waning moon'
  /** How much of it is lit, from 0 to 1. */
  lit: number
  waxing: boolean
}

/** The cycle drawn as a moon: new when it starts, full halfway. It follows the person, not the sky. */
export function moonOf(day: number, { length, period }: Cycle): MoonPhase {
  const turn = (day - 1) / length
  const lit = Math.round(((1 - Math.cos(turn * 2 * Math.PI)) / 2) * 100) / 100
  const name = day <= period ? 'New moon' : lit >= 0.93 ? 'Full moon' : turn < 0.5 ? 'Waxing moon' : 'Waning moon'
  return { name, lit, waxing: turn < 0.5 }
}

export const QUESTS = [
  'Walk home by a street you never take',
  'Send a voice note to someone you miss',
  'Cook with an ingredient you’ve never bought',
  'Take five photos of the same colour',
  'Listen to an album from the year you were born',
  'Learn to say thank you in a new language',
  'Drink something warm without touching your phone',
  'Rearrange one shelf until it makes you smile',
  'Draw the view from your window in two minutes',
  'Ask an older person for their favourite story',
  'Watch the sky until you spot a shape in the clouds',
  'Write a kind note and leave it for a stranger',
  'Try a fruit you haven’t eaten this year',
  'Dance to one whole song in your room',
  'Visit a page of the encyclopedia at random and tell someone about it',
  'Wear the thing you’re saving for a special day',
  'Have a meal outdoors, even if it’s a snack',
  'Find a plant on your way and look up its name',
  'Make a playlist for a day that hasn’t happened yet',
  'Compliment three people and mean it',
  'Read the first page of a book you own and never opened',
  'Go to bed with one thing you’re looking forward to',
  'Fix one tiny thing you’ve been walking past',
  'Learn a card trick, a knot or a paper fold',
  'Taste a dish from somewhere on your travel list',
  'Sit by a window for ten minutes and just watch',
  'Write down three sounds you can hear right now',
  'Print or save a photo that deserves a frame',
]

/** Playful lines, not predictions. */
export const STARS: { title: string; more: string }[] = [
  { title: 'Small lights count today.', more: 'Something you finished quietly deserves a second look. Let yourself be pleased with it before you move on.' },
  { title: 'Good company finds you.', more: 'Say yes to the short chat. The best part of the day may be the one you didn’t write down.' },
  { title: 'Slow is a kind of fast.', more: 'Do one thing at a time and leave a little room between them. The evening will thank you.' },
  { title: 'Your curiosity is in charge.', more: 'Follow the question that keeps coming back. You don’t need to know where it leads yet.' },
  { title: 'A soft day to begin again.', more: 'Pick up something you left halfway. You know more now than when you stopped.' },
  { title: 'Trust the simple plan.', more: 'The first idea is probably enough. Save the clever version for another day.' },
  { title: 'Something wants more space.', more: 'Clear a corner, an hour or a thought. What matters will settle there on its own.' },
  { title: 'Your words land well.', more: 'If there’s a message you’ve been putting off, today it comes out kinder than you expect.' },
  { title: 'Rest is part of the map.', more: 'You can stop before you’re tired. Nothing important is running away.' },
  { title: 'A bright idea is close.', more: 'Keep something to write on nearby. It tends to arrive while you’re doing the dishes.' },
  { title: 'Luck likes your company.', more: 'Try the thing with no guarantee. At worst you’ll have a good story.' },
  { title: 'Hold on to what is yours.', more: 'A gentle no today makes tomorrow lighter. You don’t owe a long explanation.' },
  { title: 'Beauty is in the details.', more: 'Set the table, fix the light, choose the good cup. Small care goes far.' },
  { title: 'You’re further than you think.', more: 'Look back a month before you look ahead. The road is easier to see from there.' },
]
