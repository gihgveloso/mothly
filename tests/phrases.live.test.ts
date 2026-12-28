// @vitest-environment node
// Asks the real Gemini. Uses a little of the free quota, so it only runs with `npm run test:ai`.
import { loadEnv } from 'vite'
import { describe, expect, test } from 'vitest'
import { askGemini } from '../api/interpret'
import { buildPrompt } from '../api/_prompt'
import { readReply, type InterpretRequest } from '../api/_schema'
import { applyChanges } from '../src/core/apply'
import { planDay, planSentence } from '../src/core/plan'
import { DAY, NEXT, at, day, ids, task } from '../src/test/make'

const live = process.env.npm_lifecycle_event === 'test:ai'
if (live) Object.assign(process.env, loadEnv('test', process.cwd(), ''))

const tasks = [
  { id: 'meds', title: 'Remédios', time: '08:00', date: DAY, done: false },
  { id: 'gym', title: 'Gym', time: '07:00', date: DAY, done: false },
]
async function say(text: string, now = '09:00', list: InterpretRequest['tasks'] = tasks, more: Partial<InterpretRequest> = {}) {
  const request: InterpretRequest = { text, today: DAY, now, tasks: list, ...more }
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
  const more = { extras: { pages: 0, steps: 0 }, lists: ['Inbox', 'Groceries', 'Home', 'Ideas'] }
  test('pages read go to Reading, and tick the reading task', async () => {
    const reading = [{ id: 'read', title: 'Leitura', time: '20:00', date: DAY, done: false }]
    const { actions } = await say('li 20 páginas', '09:00', reading, more)
    expect(actions).toHaveLength(2)
    expect(actions).toEqual(expect.arrayContaining([{ type: 'add_pages', pages: 20 }, { type: 'complete_task', taskId: 'read' }]))
    expect((await say('li 20 páginas', '09:00', [], more)).actions).toEqual([{ type: 'add_pages', pages: 20 }])
  })
  test('pages can be corrected', async () => {
    const { actions } = await say('na verdade foram só 10 páginas', '09:00', [], { ...more, extras: { pages: 20, steps: 0 } })
    expect(actions).toEqual([{ type: 'add_pages', pages: -10 }])
  })
  test('pages and the book they belong to', async () => {
    const duna = { id: 'duna', title: 'Duna', page: 40, pages: 300 }
    const both = { ...more, books: [duna, { id: 'casmurro', title: 'Dom Casmurro', page: 10, pages: 200 }] }
    expect((await say('li até a página 80', '09:00', [], { ...more, books: [duna] })).actions).toEqual([{ type: 'reach_page', page: 80, bookId: 'duna' }])
    expect((await say('li 20 páginas de Dom Casmurro', '09:00', [], both)).actions).toEqual([{ type: 'add_pages', pages: 20, bookId: 'casmurro' }])
    expect((await say('li 20 páginas', '09:00', [], both)).question).toContain('Which book')
    expect((await say('li 20 páginas\n(You asked: Which book was it, Duna or Dom Casmurro?)\n(I answered: o Duna)', '09:00', [], both)).actions).toEqual([{ type: 'add_pages', pages: 20, bookId: 'duna' }])
  })
  test('steps and shopping', async () => {
    expect((await say('andei 5 mil passos', '09:00', [], more)).actions).toEqual([{ type: 'log_steps', steps: 5000 }])
    expect((await say('põe leite na lista de compras', '09:00', [], more)).actions).toMatchObject([{ type: 'add_item', list: 'Groceries' }])
  })
  test('something that repeats on some days', async () => {
    const known = { ...more, repeats: true }
    expect((await say('pilates terça, quinta e sexta às 9 da manhã', '09:00', [], known)).actions).toMatchObject([
      { type: 'add_task', time: '09:00', date: NEXT, repeat: { every: 'week', weekdays: [2, 4, 5] } },
    ])
    expect((await say('estudar francês todo dia de semana às 19h', '09:00', [], known)).actions).toMatchObject([
      { type: 'add_task', time: '19:00', repeat: { every: 'week', weekdays: [1, 2, 3, 4, 5] } },
    ])
  })
  test('bedtime with no morning or night is at night', async () => {
    expect((await say('dormir às 10 e meia', '09:00', [], more)).actions).toMatchObject([{ type: 'add_task', date: DAY, time: '22:30' }])
  })
  test('an unclear request asks instead of guessing', async () => {
    const reply = await say('move it to later')
    expect(reply.actions).toEqual([])
    expect(reply.question).toBeTruthy()
  })
  test('planning gives times to what is flexible and leaves the rest alone', async () => {
    const list = [
      { id: 'meds', title: 'Remédio', time: '20:00', date: DAY, done: false, kind: 'fixed' as const, durationMin: 5 },
      { id: 'read', title: 'Ler', time: null, date: DAY, done: false, kind: 'flexible' as const, durationMin: 30 },
      { id: 'gym', title: 'Gym', time: '07:00', date: DAY, done: false, kind: 'flexible' as const, durationMin: 60 },
    ]
    const state = day(list.map((t) => task(t)))
    const now = at('14:00')
    const { actions } = await say(planSentence(state, now), '14:00', list)
    expect(actions.some((a) => a.type === 'move_task')).toBe(true)
    // Checked and completed the same way the app does it.
    const planned = applyChanges(state, planDay(state, actions, now, ids())).tasks
    const time = (id: string) => planned.find((t) => t.id === id)!.time!
    expect(time('meds')).toBe('20:00')
    expect(time('read') >= '14:00' && time('gym') >= '14:00').toBe(true)
  })
})
