// @vitest-environment node
// Asks the real Gemini. Uses a little of the free quota, so it only runs with `npm run test:ai`.
import { loadEnv } from 'vite'
import { describe, expect, test } from 'vitest'
import { askGemini } from '../api/interpret'
import { buildPrompt } from '../api/_prompt'
import { readReply, type InterpretRequest } from '../api/_schema'
import { DAY, NEXT } from '../src/test/make'

const live = process.env.npm_lifecycle_event === 'test:ai'
if (live) Object.assign(process.env, loadEnv('test', process.cwd(), ''))

const tasks = [
  { id: 'meds', title: 'Remédios', time: '08:00', date: DAY, done: false },
  { id: 'gym', title: 'Gym', time: '07:00', date: DAY, done: false },
]
async function say(text: string, now = '09:00', list = tasks) {
  const request: InterpretRequest = { text, today: DAY, now, tasks: list }
  return readReply(await askGemini(buildPrompt(request)), request)
}

describe.skipIf(!live)('real phrases', { timeout: 40_000 }, () => {
  const three = [
    { type: 'complete_task', taskId: 'meds' },
    { type: 'add_water', glasses: 2 },
    { type: 'move_task', taskId: 'gym', date: DAY, time: '18:00' },
  ]
  test('main sentence in English', async () => {
    expect((await say('took my meds, two glasses of water and gym at 6')).actions).toEqual(three)
  })
  test('main sentence in Portuguese', async () => {
    expect((await say('tomei meus remédios, dois copos d’água e academia às 6')).actions).toEqual(three)
  })
  test('after 18:00, "at 6" is tomorrow', async () => {
    expect((await say('gym at 6', '19:00')).actions).toEqual([{ type: 'move_task', taskId: 'gym', date: NEXT, time: '18:00' }])
  })
  test('something done that was not planned', async () => {
    expect((await say('tomei o antibiótico', '09:00', [])).actions).toMatchObject([{ type: 'add_task', done: true, date: DAY }])
  })
  test('an unclear request asks instead of guessing', async () => {
    const reply = await say('move it to later')
    expect(reply.actions).toEqual([])
    expect(reply.question).toBeTruthy()
  })
})
