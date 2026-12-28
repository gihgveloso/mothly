import { z } from 'zod'
import { addDays, toMinutes } from '../src/core/date.js'
import type { Action } from '../src/core/types.js'

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const parsed = new Date(`${d}T00:00:00Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(d)
  })
const mood = z.enum(['stormy', 'rainy', 'cloudy', 'partly', 'sunny'])

export const requestSchema = z
  .object({
    text: z.string().trim().min(1).max(2000).optional(),
    audio: z.object({ base64: z.string().min(1), mime: z.literal('audio/wav') }).optional(),
    today: date,
    now: time,
    tasks: z
      .array(z.object({ id: z.string().max(64), title: z.string().max(200), time: time.nullable(), date, done: z.boolean(),
        kind: z.enum(['fixed', 'flexible']).optional(), durationMin: z.number().int().min(1).max(1440).optional() }))
      .max(200),
    // Only sent by the versions of the app that know the block actions.
    extras: z.object({ pages: z.number().int().min(0), steps: z.number().int().min(0) }).optional(),
    lists: z.array(z.string().min(1).max(40)).max(50).optional(),
    /** This version of the app knows about repetitions. */
    repeats: z.boolean().optional(),
    /** The books being read. Only sent by the versions with the shelf. */
    books: z.array(z.object({ id: z.string().max(64), title: z.string().max(200), page: z.number().int().min(0), pages: z.number().int().min(1).nullable() })).max(20).optional(),
  })
  .refine((r) => Boolean(r.text || r.audio))
export type InterpretRequest = z.infer<typeof requestSchema>

export interface InterpretResult {
  heard: string
  actions: Action[]
  question: string | null
}

const text = (description: string) => ({ type: ['string', 'null'], description })
const integer = (description: string) => ({ type: ['integer', 'null'], description })

/** What the model must return. Flat on purpose: Gemini ignores unions, so each action is checked again below. */
export const replyJsonSchema = {
  type: 'object',
  properties: {
    heard: { type: 'string', description: 'What the person said, word for word, in the language they used.' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            enum: [
              'complete_task', 'uncomplete_task', 'add_task', 'move_task', 'add_water',
              'log_sleep', 'set_mood', 'shift_day', 'minimum_day',
              'add_pages', 'reach_page', 'log_steps', 'add_item',
            ],
          },
          taskId: text('complete_task, uncomplete_task, move_task: an id from the list.'),
          title: text('add_task, add_item: a short title in the language the person used.'),
          date: text('add_task, move_task: YYYY-MM-DD.'),
          time: text('add_task, move_task: HH:mm, 24 hours. null when no time was given.'),
          durationMin: integer('add_task: minutes. A sensible guess when not said.'),
          kind: { type: ['string', 'null'], enum: ['fixed', 'flexible', null], description: 'add_task: fixed for appointments, classes, meetings and medication; otherwise flexible.' },
          life: { type: ['string', 'null'], enum: ['study', 'work', 'family', 'sport', 'home', 'me', null], description: 'add_task: the part of life it belongs to, only when it is clear.' },
          every: { type: ['string', 'null'], enum: ['week', 'month', 'year', null], description: 'add_task: only when it repeats.' },
          weekdays: { type: ['array', 'null'], items: { type: 'integer' }, description: 'add_task with every week: 1 is Monday and 7 is Sunday.' },
          done: { type: ['boolean', 'null'], description: 'add_task: true when it already happened.' },
          glasses: integer('add_water: glasses to add, negative to take back.'),
          minutes: integer('log_sleep: total minutes slept.'),
          pages: integer('add_pages: pages to add, negative to take back.'),
          page: integer('reach_page: the page they are on now.'),
          bookId: text('add_pages, reach_page: an id from books, only when they say which book. none when it is about something else.'),
          steps: integer('log_steps: total steps of the day.'),
          list: text('add_item: one of the names in lists.'),
          mood: { type: ['string', 'null'], enum: ['stormy', 'rainy', 'cloudy', 'partly', 'sunny', null] },
          delayMin: integer('shift_day: how many minutes late the person is.'),
        },
        required: ['type'],
      },
    },
    question: { type: ['string', 'null'], description: 'One short question in English when unsure, otherwise null.' },
  },
  required: ['heard', 'actions', 'question'],
}

const replySchema = z.object({
  heard: z.string().max(4000).catch(''),
  actions: z.array(z.record(z.string(), z.unknown())).catch([]),
  question: z.string().trim().min(1).max(500).nullable().catch(null),
})

/** The first version of the app, still open on some phone, doesn't know these. */
const NEWER = new Set<Action['type']>(['add_pages', 'log_steps', 'add_item'])

/** Minutes after its time in which something can still be meant for today. */
const GRACE = 15

const LOST = 'I didn’t find anything to change there. Can you say it another way?'

const WHICH = 'Which book was it'
const BACK = 'Did you go back to page'

/** The book something was said about, or what to ask when it could be more than one. */
function findBook(request: InterpretRequest, said: string | undefined): { id: string | null } | { ask: string } {
  const books = request.books ?? []
  const known = books.find((b) => b.id === said)
  if (known) return { id: known.id }
  if (said === 'none' || !books.length) return { id: null }
  if (books.length === 1) return { id: books[0].id }
  // Asked once already and still not clear: the pages count for the day alone.
  if (request.text?.includes(WHICH)) return { id: null }
  const names = books.map((b) => b.title)
  return { ask: `${WHICH}, ${names.slice(0, -1).join(', ')} or ${names.at(-1)}?` }
}

/** Turns the model's reply into actions the app can trust, dropping whatever doesn't hold up. */
export function readReply(raw: string, request: InterpretRequest): InterpretResult {
  const reply = replySchema.parse(JSON.parse(raw))
  if (reply.question) return { heard: reply.heard, actions: [], question: reply.question }

  const byId = new Map(request.tasks.map((t) => [t.id, t]))
  const taskId = z.string().refine((id) => byId.has(id))
  const actionSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('complete_task'), taskId }),
    z.object({ type: z.literal('uncomplete_task'), taskId }),
    z.object({
      type: z.literal('add_task'),
      title: z.string().trim().min(1).max(200),
      date: date.default(request.today),
      time: time.nullable().default(null),
      durationMin: z.number().int().min(1).max(1440).default(30),
      kind: z.enum(['fixed', 'flexible']).default('flexible'),
      done: z.literal(true).optional().catch(undefined),
      life: z.enum(['study', 'work', 'family', 'sport', 'home', 'me']).optional().catch(undefined),
      every: z.enum(['week', 'month', 'year']).optional().catch(undefined),
      weekdays: z.array(z.number().int().min(1).max(7)).default([]).catch([]),
    }),
    z.object({ type: z.literal('move_task'), taskId, date: date.optional(), time: time.optional() }),
    z.object({ type: z.literal('add_water'), glasses: z.number().int().min(-30).max(30).refine((n) => n !== 0) }),
    z.object({ type: z.literal('log_sleep'), minutes: z.number().int().min(0).max(1440) }),
    z.object({ type: z.literal('set_mood'), mood }),
    z.object({ type: z.literal('shift_day'), delayMin: z.number().int().min(1).max(720) }),
    z.object({ type: z.literal('minimum_day') }),
    z.object({ type: z.literal('add_pages'), pages: z.number().int().min(-5000).max(5000).refine((n) => n !== 0), bookId: z.string().optional().catch(undefined) }),
    z.object({ type: z.literal('reach_page'), page: z.number().int().min(0).max(100_000), bookId: z.string().optional().catch(undefined) }),
    z.object({ type: z.literal('log_steps'), steps: z.number().int().min(0).max(200_000) }),
    z.object({ type: z.literal('add_item'), title: z.string().trim().min(1).max(300), list: z.string().default('') }),
  ])

  // "At 6", said at 19:00, is tomorrow. The model is told so and still forgets now and then.
  const nextTime = (day: string, at: string) =>
    day === request.today && toMinutes(at) + GRACE < toMinutes(request.now) ? addDays(day, 1) : day
  const finished = new Set(reply.actions.filter((a) => a.type === 'complete_task').map((a) => a.taskId))

  let ask: string | null = null
  const actions = reply.actions.slice(0, 40).flatMap((candidate): Action[] => {
    const said = Object.fromEntries(Object.entries(candidate).filter(([, value]) => value !== null))
    const parsed = actionSchema.safeParse(said)
    if (!parsed.success) return []
    const action = parsed.data
    if (!request.extras && NEWER.has(action.type)) return []
    if (action.type === 'add_pages' || action.type === 'reach_page') {
      if (!request.books) return action.type === 'add_pages' ? [{ type: 'add_pages', pages: action.pages }] : []
      const found = findBook(request, action.bookId)
      if ('ask' in found) {
        ask ??= found.ask
        return []
      }
      if (action.type === 'add_pages') return [{ type: 'add_pages', pages: action.pages, bookId: found.id }]
      const book = request.books.find((b) => b.id === found.id)
      if (!book) {
        ask ??= 'How many pages did you read today?'
        return []
      }
      if (action.page < book.page && !request.text?.includes(BACK)) {
        ask ??= `You were on page ${book.page} of ${book.title}. ${BACK} ${action.page}?`
        return []
      }
      return [{ type: 'reach_page', page: action.page, bookId: book.id }]
    }
    if (action.type === 'add_item') {
      const list = request.lists?.find((l) => l.toLowerCase() === action.list.trim().toLowerCase())
      return [{ ...action, list: list ?? 'Inbox' }]
    }
    if (action.type === 'move_task') {
      const current = byId.get(action.taskId)!
      const day = action.date ?? current.date
      const onlyTheDay = day !== current.date && (!action.time || action.time === current.time)
      const stays = !action.time || onlyTheDay || finished.has(action.taskId)
      return [{ ...action, date: stays ? day : nextTime(day, action.time!), time: action.time ?? current.time }]
    }
    if (action.type === 'add_task') {
      const { done, every, weekdays, life, ...plain } = action
      const rest = {
        ...plain,
        ...(life && request.repeats && { life }),
        ...(every && !done && request.repeats && { repeat: { every, weekdays: [...new Set(weekdays)].sort() } }),
      }
      return [done ? { ...rest, done } : { ...rest, date: rest.time ? nextTime(rest.date, rest.time) : rest.date }]
    }
    return [action]
  })
  // The answer comes back together with the whole sentence, so nothing else said is lost.
  if (ask) return { heard: reply.heard, actions: [], question: ask }
  return { heard: reply.heard, actions, question: actions.length ? null : LOST }
}
