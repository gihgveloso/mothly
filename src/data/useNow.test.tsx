import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useNow } from './useNow'
import { localDate } from '../core/date'

afterEach(() => vi.useRealTimers())

test('the day turns at midnight while the app stays open', () => {
  vi.useFakeTimers({ now: new Date('2026-12-28T23:59:40') })
  const { result } = renderHook(() => useNow())
  expect(localDate(result.current)).toBe('2026-12-28')
  act(() => void vi.advanceTimersByTime(60_000))
  expect(localDate(result.current)).toBe('2026-12-29')
})
