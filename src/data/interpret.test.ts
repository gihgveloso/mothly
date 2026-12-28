import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DAY, book, day, task } from '../test/make'

const getSession = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ supabase: { auth: { getSession } } }))
import { interpret } from './interpret'

const fetchMock = vi.fn()
beforeEach(() => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'token' } } })
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.useFakeTimers({ now: new Date(`${DAY}T09:05:00`), toFake: ['Date'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('sends the sentence with the local time and only what the AI needs about each task', async () => {
  const answer = { heard: 'x', actions: [], question: null }
  fetchMock.mockResolvedValue(Response.json(answer))
  expect(await interpret({ text: 'gym at 6' }, day([task({ id: 'g', title: 'Gym', time: '07:00' })]), [], [book(), book({ id: 'x', shelf: 'want' })])).toEqual(answer)
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/interpret')
  expect(init.headers.authorization).toBe('Bearer token')
  expect(JSON.parse(init.body)).toEqual({
    text: 'gym at 6', today: DAY, now: '09:05',
    tasks: [{ id: 'g', title: 'Gym', time: '07:00', date: DAY, done: false, kind: 'flexible', durationMin: 30 }],
    extras: { pages: 0, steps: 0 },
    lists: [],
    repeats: true,
    // Only the ones being read.
    books: [{ id: 'b', title: 'Duna', page: 40, pages: 300 }],
  })
})

test('audio travels as base64', async () => {
  fetchMock.mockResolvedValue(Response.json({ heard: '', actions: [], question: null }))
  await interpret({ audio: new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/wav' }) }, day())
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).audio).toEqual({ base64: 'AQID', mime: 'audio/wav' })
})

test('tells the reasons for failing apart', async () => {
  fetchMock.mockResolvedValue(Response.json({ error: 'ai_unavailable' }, { status: 502 }))
  await expect(interpret({ text: 'a' }, day())).rejects.toMatchObject({ reason: 'ai_unavailable' })
  fetchMock.mockResolvedValue(Response.json({ error: 'not_allowed' }, { status: 403 }))
  await expect(interpret({ text: 'a' }, day())).rejects.toMatchObject({ reason: 'not_allowed' })
  fetchMock.mockResolvedValue(new Response('<html>gateway</html>', { status: 504 }))
  await expect(interpret({ text: 'a' }, day())).rejects.toMatchObject({ reason: 'ai_unavailable' })
  fetchMock.mockRejectedValue(new TypeError('Load failed'))
  await expect(interpret({ text: 'a' }, day())).rejects.toMatchObject({ reason: 'offline' })
})
