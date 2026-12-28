import { beforeEach, expect, test, vi } from 'vitest'

const db = vi.hoisted(() => ({ upsert: vi.fn(), eq: vi.fn(), one: vi.fn() }))
vi.mock('./supabase', () => ({
  supabase: { from: () => ({ upsert: db.upsert, delete: () => ({ eq: db.eq }), select: () => ({ eq: () => ({ maybeSingle: db.one }) }) }) },
}))
import { currentDevice, keepDevice, readiness, setNames, turnOff, turnOn } from './push'

const subscription = (endpoint: string) => ({ endpoint, unsubscribe: vi.fn(async () => true), toJSON: () => ({ endpoint, keys: { p256dh: 'key', auth: 'auth' } }) })
const manager = { getSubscription: vi.fn(), subscribe: vi.fn() }
const permission = { now: 'default', ask: vi.fn() }

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('last-user', '"u1"')
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'AQAB')
  permission.now = 'default'
  permission.ask.mockReset().mockImplementation(async () => (permission.now = 'granted'))
  vi.stubGlobal('Notification', { get permission() { return permission.now }, requestPermission: permission.ask })
  vi.stubGlobal('PushManager', class {})
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(), getRegistration: async () => ({ pushManager: manager }) } })
  db.upsert.mockReset().mockResolvedValue({ data: null, error: null })
  db.eq.mockReset().mockResolvedValue({ data: null, error: null })
  db.one.mockReset().mockResolvedValue({ data: null, error: null })
  manager.getSubscription.mockReset().mockResolvedValue(null)
  manager.subscribe.mockReset().mockResolvedValue(subscription('https://push/new'))
})

test('says what this device can do', () => {
  expect(readiness()).toBe('ready')
  permission.now = 'denied'
  expect(readiness()).toBe('blocked')
  vi.stubGlobal('PushManager', undefined)
  // The key exists on window even when it has no value, so take it away.
  Reflect.deleteProperty(window, 'PushManager')
  expect(readiness()).toBe('install')
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', '')
  expect(readiness()).toBe('missing')
})

test('turning on writes this device down, with a fresh address and its time zone', async () => {
  const old = subscription('https://push/old')
  manager.getSubscription.mockResolvedValue(old)
  expect(await turnOn()).toEqual({ on: true, names: true })
  expect(old.unsubscribe).toHaveBeenCalled()
  expect(manager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: new Uint8Array([1, 0, 1]) })
  expect(db.upsert).toHaveBeenCalledWith({ endpoint: 'https://push/new', p256dh: 'key', auth: 'auth', tz: 'America/Sao_Paulo', show_names: true }, { onConflict: 'endpoint' })
})

test('a no is a no', async () => {
  permission.ask.mockResolvedValue('denied')
  expect(await turnOn()).toBeNull()
  expect(manager.subscribe).not.toHaveBeenCalled()
})

test('opening the app keeps the device up to date only where it was turned on', async () => {
  permission.now = 'granted'
  await keepDevice()
  expect(db.upsert).not.toHaveBeenCalled()
  await turnOn()
  manager.getSubscription.mockResolvedValue(subscription('https://push/new'))
  await setNames(false)
  db.upsert.mockClear()
  // The phone dropped the old address by itself. The names stay hidden.
  manager.getSubscription.mockResolvedValue(null)
  await keepDevice()
  expect(db.upsert).toHaveBeenCalledWith(expect.objectContaining({ endpoint: 'https://push/new', show_names: false }), expect.anything())
  // Someone else signed in on this device.
  db.upsert.mockClear()
  localStorage.setItem('last-user', '"u2"')
  await keepDevice()
  expect(db.upsert).not.toHaveBeenCalled()
})

test('names stay hidden after turning off and on again', async () => {
  await turnOn()
  manager.getSubscription.mockResolvedValue(subscription('https://push/new'))
  await setNames(false)
  await turnOff()
  expect(await currentDevice()).toBeNull()
  expect(await turnOn()).toEqual({ on: true, names: false })
})

test('turning off lets go of the address, even when the database cannot be reached', async () => {
  await turnOn()
  const now = subscription('https://push/new')
  manager.getSubscription.mockResolvedValue(now)
  db.eq.mockResolvedValue({ data: null, error: { message: 'boom' } })
  await turnOff()
  expect(now.unsubscribe).toHaveBeenCalled()
  db.upsert.mockClear()
  await keepDevice()
  expect(db.upsert).not.toHaveBeenCalled()
})
