import { expect, test, vi } from 'vitest'
import { DAY } from '../test/make'

const never = { then: vi.fn(() => new Promise(() => {})) }
vi.mock('./supabase', () => ({ supabase: { rpc: () => never } }))
import { loadDay } from './day'

// Without this, an expired session makes the client retry for up to half a minute before giving up.
test('offline fails right away instead of waiting for the network', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await expect(loadDay(DAY)).rejects.toMatchObject({ kind: 'offline' })
  expect(never.then).not.toHaveBeenCalled()
})
