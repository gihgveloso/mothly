import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { DayState } from '../core/types'
import { DAY, day, task } from '../test/make'
import { DataError } from './errors'

const data = vi.hoisted(() => ({ loadDay: vi.fn(), saveChanges: vi.fn() }))
vi.mock('./day', () => data)
import { useDay } from './useDay'

const start = day([task({ id: 'a' })])
const tick = (s: DayState) => [{ table: 'tasks' as const, before: s.tasks[0], after: { ...s.tasks[0], done: true } }]

beforeEach(() => {
  localStorage.clear()
  data.loadDay.mockReset().mockResolvedValue(start)
  data.saveChanges.mockReset().mockResolvedValue(0)
})

async function open() {
  const hook = renderHook(() => useDay(DAY))
  await waitFor(() => expect(hook.result.current.state).not.toBeNull())
  return hook
}

test('a change shows at once and is saved', async () => {
  const { result } = await open()
  await act(() => result.current.commit(tick))
  expect(result.current.state?.tasks[0].done).toBe(true)
  expect(data.saveChanges).toHaveBeenCalledWith(tick(start), { undo: false })
})

test('a day kept by the previous version opens without connection', async () => {
  const { extras: _, ...old } = start
  localStorage.setItem('last-day', JSON.stringify(old))
  data.loadDay.mockReturnValue(new Promise(() => {}))
  const { result } = renderHook(() => useDay(DAY))
  expect(result.current.state).toEqual(start)
})

test('failed save rolls back the screen', async () => {
  const { result } = await open()
  data.saveChanges.mockRejectedValue(new DataError('other', 'boom'))
  await act(() => expect(result.current.commit(tick)).rejects.toThrow())
  expect(result.current.state).toEqual(start)
})

test('a conflict reloads what the other device saved', async () => {
  const { result } = await open()
  const theirs = day([task({ id: 'a', title: 'Renamed elsewhere' })])
  data.saveChanges.mockRejectedValue(new DataError('conflict', 'conflict'))
  data.loadDay.mockResolvedValue(theirs)
  await act(() => expect(result.current.commit(tick)).rejects.toMatchObject({ kind: 'conflict' }))
  expect(result.current.state).toEqual(theirs)
})

test('offline shows cached day and blocks commit', async () => {
  ;(await open()).unmount()
  data.loadDay.mockRejectedValue(new DataError('offline', 'no network'))
  const { result } = await open()
  await waitFor(() => expect(result.current).toMatchObject({ state: start, offline: true }))
  await act(() => expect(result.current.commit(tick)).rejects.toMatchObject({ kind: 'offline' }))
  expect(result.current.state).toEqual(start)
  expect(data.saveChanges).not.toHaveBeenCalled()
})

test('coming back online loads the day again', async () => {
  data.loadDay.mockRejectedValueOnce(new DataError('offline', 'no network'))
  const { result } = renderHook(() => useDay(DAY))
  await waitFor(() => expect(result.current.failed).toBe(true))
  act(() => void window.dispatchEvent(new Event('online')))
  await waitFor(() => expect(result.current).toMatchObject({ state: start, offline: false, failed: false }))
})

test('two quick changes are saved one after the other', async () => {
  const { result } = await open()
  const water = (s: DayState) => [
    { table: 'day_logs' as const, before: s.log, after: { ...s.log, waterGlasses: s.log.waterGlasses + 1 } },
  ]
  await act(() => Promise.all([result.current.commit(water), result.current.commit(water)]))
  expect(result.current.state?.log.waterGlasses).toBe(2)
  expect(data.saveChanges.mock.calls[1][0][0].before.waterGlasses).toBe(1)
})

test('a tap while the day is reloading is not lost when the reload arrives', async () => {
  const { result } = await open()
  let arrive = (_: DayState) => {}
  data.loadDay.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  let saved: Promise<unknown> = Promise.resolve()
  act(() => void (saved = result.current.commit(tick)))
  await act(async () => {
    arrive({ ...start, log: { ...start.log, waterGlasses: 5 } })
    await saved
  })
  expect(result.current.state?.tasks[0].done).toBe(true)
  expect(result.current.state?.log.waterGlasses).toBe(5)
})

test('coming back to the tab shows the same day at once', async () => {
  ;(await open()).unmount()
  data.loadDay.mockReturnValue(new Promise(() => {}))
  expect(renderHook(() => useDay(DAY)).result.current.state).toEqual(start)
  expect(renderHook(() => useDay('2026-12-29')).result.current.state).toBeNull()
})
