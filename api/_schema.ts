import { z } from 'zod'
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
            ],
          },
          taskId: text('complete_task, uncomplete_task, move_task: an id from the list.'),
          title: text('add_task: a short title in the language the person used.'),
          date: text('add_task, move_task: YYYY-MM-DD.'),
          time: text('add_task, move_task: HH:mm, 24 hours. null when no time was given.'),
          durationMin: integer('add_task: minutes. A sensible guess when not said.'),
          kind: { type: ['string', 'null'], enum: ['fixed', 'flexible', null], description: 'add_task: fixed for appointments, classes, meetings and medication; otherwise flexible.' },
          done: { type: ['boolean', 'null'], description: 'add_task: true when it already happened.' },
          glasses: integer('add_water: glasses to add, negative to take back.'),
          minutes: integer('log_sleep: total minutes slept.'),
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

const LOST = 'I didn’t find anything to change there. Can you say it another way?'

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
    }),
    z.object({ type: z.literal('move_task'), taskId, date: date.optional(), time: time.optional() }),
    z.object({ type: z.literal('add_water'), glasses: z.number().int().min(-30).max(30).refine((n) => n !== 0) }),
    z.object({ type: z.literal('log_sleep'), minutes: z.number().int().min(0).max(1440) }),
    z.object({ type: z.literal('set_mood'), mood }),
    z.object({ type: z.literal('shift_day'), delayMin: z.number().int().min(1).max(720) }),
    z.object({ type: z.literal('minimum_day') }),
  ])

  const actions = reply.actions.slice(0, 40).flatMap((candidate): Action[] => {
    const said = Object.fromEntries(Object.entries(candidate).filter(([, value]) => value !== null))
    const parsed = actionSchema.safeParse(said)
    if (!parsed.success) return []
    const action = parsed.data
    if (action.type === 'move_task') {
      const current = byId.get(action.taskId)!
      return [{ ...action, date: action.date ?? current.date, time: action.time ?? current.time }]
    }
    if (action.type === 'add_task') {
      const { done, ...rest } = action
      return [done ? { ...rest, done } : rest]
    }
    return [action]
  })
  return { heard: reply.heard, actions, question: actions.length ? null : LOST }
}
