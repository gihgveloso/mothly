// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'

function worker(windows: object[] = []) {
  const on: Record<string, (e: object) => void> = {}
  const self = { addEventListener: (name: string, f: (e: object) => void) => (on[name] = f), registration: { showNotification: vi.fn(async () => {}) }, clients: { matchAll: async () => windows, openWindow: vi.fn(async () => {}) } }
  new Function('self', readFileSync('public/push-sw.js', 'utf8'))(self)
  const fire = async (name: string, event: object) => {
    let work: unknown
    on[name]({ ...event, waitUntil: (w: unknown) => (work = w) })
    await work
  }
  return { self, fire }
}

test('a push shows its text, and one that cannot be read still shows something', async () => {
  const { self, fire } = worker()
  await fire('push', { data: { json: () => ({ title: 'Remédio', body: '08:00', tag: 't1' }) } })
  expect(self.registration.showNotification).toHaveBeenLastCalledWith('Remédio', { body: '08:00', tag: 't1', icon: '/icon-192.png' })
  await fire('push', { data: null })
  expect(self.registration.showNotification).toHaveBeenLastCalledWith('Mothly', expect.objectContaining({ body: 'Something in your day' }))
})

test('tapping it goes to the open app, or opens it', async () => {
  const notification = { close: vi.fn() }
  const open = { focus: vi.fn(async () => {}) }
  const running = worker([open])
  await running.fire('notificationclick', { notification })
  expect(open.focus).toHaveBeenCalled()
  const closed = worker()
  await closed.fire('notificationclick', { notification })
  expect(closed.self.clients.openWindow).toHaveBeenCalledWith('/')
  expect(notification.close).toHaveBeenCalledTimes(2)
})
