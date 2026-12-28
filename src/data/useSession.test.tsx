import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), onAuthStateChange: vi.fn() }))
vi.mock('./supabase', () => ({ supabase: { auth } }))
import { useSession } from './useSession'

let emit: (event: string, session: unknown) => void
const session = { user: { id: 'u1' } }

beforeEach(() => {
  localStorage.clear()
  auth.onAuthStateChange.mockImplementation((fn) => {
    emit = fn
    return { data: { subscription: { unsubscribe() {} } } }
  })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
})

test('no session asks the person to sign in, and signing in opens the app', async () => {
  auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
  const { result } = renderHook(() => useSession())
  expect(result.current).toBeUndefined()
  await waitFor(() => expect(result.current).toBeNull())
  act(() => emit('SIGNED_IN', session))
  expect(result.current).toBe('u1')
})

test('offline opens as the last person, without waiting for the network', async () => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  const first = renderHook(() => useSession())
  await waitFor(() => expect(first.result.current).toBe('u1'))
  first.unmount()

  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  auth.getSession.mockReturnValue(new Promise(() => {}))
  expect(renderHook(() => useSession()).result.current).toBe('u1')
})

test('opens as the last person while the session is being renewed', async () => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  const first = renderHook(() => useSession())
  await waitFor(() => expect(first.result.current).toBe('u1'))
  first.unmount()

  // The phone still says there is a connection, and the renewal takes its time.
  let answer = (_: unknown) => {}
  auth.getSession.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  const { result } = renderHook(() => useSession())
  expect(result.current).toBe('u1')

  // The session really ended: the next opening asks to sign in from the start.
  await act(async () => answer({ data: { session: null }, error: null }))
  expect(result.current).toBeNull()
  auth.getSession.mockReturnValue(new Promise(() => {}))
  expect(renderHook(() => useSession()).result.current).toBeUndefined()
})

test('after signing out, offline no longer opens the app', async () => {
  auth.getSession.mockResolvedValue({ data: { session }, error: null })
  const { result } = renderHook(() => useSession())
  await waitFor(() => expect(result.current).toBe('u1'))
  act(() => emit('SIGNED_OUT', null))
  expect(result.current).toBeNull()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  expect(renderHook(() => useSession()).result.current).not.toBe('u1')
})
