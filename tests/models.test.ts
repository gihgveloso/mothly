// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { firstAnswer } from '../api/_models'

const busy = Object.assign(new Error('busy'), { status: 503 })
const hang = (signal: AbortSignal) =>
  new Promise<string>((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('late', 'AbortError'))))

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.useRealTimers())

test('the first model answers and the second is not called', async () => {
  const call = vi.fn().mockResolvedValue('ok')
  expect(await firstAnswer('lite, flash', call)).toBe('ok')
  expect(call.mock.calls.map(([model]) => model)).toEqual(['lite'])
})

test.each([404, 429, 500, 503, 504])('a %i moves on to the next model', async (status) => {
  const call = vi.fn().mockRejectedValueOnce(Object.assign(new Error(), { status })).mockResolvedValue('ok')
  expect(await firstAnswer('lite,flash', call)).toBe('ok')
  expect(call.mock.calls.map(([model]) => model)).toEqual(['lite', 'flash'])
})

test('a model that hangs gives its place to the next', async () => {
  const call = vi.fn((model: string, signal: AbortSignal) => (model === 'lite' ? hang(signal) : Promise.resolve('ok')))
  const answer = firstAnswer('lite,flash', call)
  await vi.advanceTimersByTimeAsync(12_000)
  expect(await answer).toBe('ok')
})

test('when all are busy, the first gets one more try', async () => {
  const call = vi.fn().mockRejectedValueOnce(busy).mockRejectedValueOnce(busy).mockResolvedValue('ok')
  const answer = firstAnswer('lite,flash', call)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(await answer).toBe('ok')
  expect(call.mock.calls.map(([model]) => model)).toEqual(['lite', 'flash', 'lite'])
})

test('it gives up within 25 seconds, before the server is stopped', async () => {
  const start = Date.now()
  const answer = firstAnswer('lite,flash', (_, signal) => hang(signal)).catch(() => Date.now() - start)
  await vi.advanceTimersByTimeAsync(30_000)
  expect(await answer).toBeLessThanOrEqual(25_000)
})

test('a refused key fails at once, since another model would refuse it too', async () => {
  const call = vi.fn().mockRejectedValue(Object.assign(new Error(), { status: 403 }))
  await expect(firstAnswer('lite,flash', call)).rejects.toMatchObject({ status: 403 })
  expect(call).toHaveBeenCalledTimes(1)
})
