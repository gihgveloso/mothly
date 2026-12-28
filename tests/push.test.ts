// @vitest-environment node
import { createECDH, randomBytes } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { generateVAPIDKeys } from 'web-push'
import { createHandler, deliver, knownAddress } from '../api/push'

const phone = 'https://web.push.apple.com/abc'
const message = (over: object = {}) => ({ endpoint: phone, p256dh: 'key', auth: 'auth', title: 'Remédio', body: '08:00', tag: 't1', ...over })
const send = vi.fn()
const POST = createHandler({ send, secret: () => 's3cret' })
const ask = (body: unknown, secret: string | null = 's3cret') =>
  POST(new Request('https://mothly.test/api/push', { method: 'POST', headers: secret === null ? {} : { 'x-push-secret': secret }, body: typeof body === 'string' ? body : JSON.stringify(body) }))
const failing = (statusCode?: number) => Object.assign(new Error('push'), { statusCode })

test('401 without the secret, with another one, or before there is one', async () => {
  send.mockReset()
  expect((await ask([message()], null)).status).toBe(401)
  expect((await ask([message()], 's3cre')).status).toBe(401)
  expect((await createHandler({ send, secret: () => '' })(new Request('https://x.test', { method: 'POST', headers: { 'x-push-secret': '' }, body: '[]' }))).status).toBe(401)
  expect(send).not.toHaveBeenCalled()
})

test('sends each message with its text', async () => {
  send.mockReset().mockResolvedValue(undefined)
  const reply = await ask([message()])
  expect(reply.status).toBe(200)
  expect(await reply.json()).toEqual({ gone: [], failed: [] })
  expect(send).toHaveBeenCalledWith({ endpoint: phone, keys: { p256dh: 'key', auth: 'auth' } }, JSON.stringify({ title: 'Remédio', body: '08:00', tag: 't1' }))
})

test('only Apple, Google, Mozilla and Windows push addresses', async () => {
  for (const good of [phone, 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-bl2p.notify.windows.com/w/?token=x']) expect(knownAddress(good)).toBe(true)
  for (const bad of ['http://web.push.apple.com/x', 'https://web.push.apple.com.evil.test/x', 'https://evilpush.apple.com/x', 'https://web.push.apple.com:8443/x', 'https://a@web.push.apple.com/x', 'https://169.254.169.254/', 'nonsense']) expect(knownAddress(bad)).toBe(false)
  send.mockReset().mockResolvedValue(undefined)
  const reply = await ask([message({ endpoint: 'https://evil.test/x' }), message()])
  // One bad address doesn't stop the others, and it is forgotten.
  expect(await reply.json()).toEqual({ gone: ['https://evil.test/x'], failed: [] })
  expect(send).toHaveBeenCalledTimes(1)
})

test('an expired device is forgotten, and any other failure is told apart', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  send.mockReset().mockRejectedValueOnce(failing(410)).mockRejectedValueOnce(failing(404)).mockRejectedValueOnce(failing(500)).mockRejectedValueOnce(failing())
  const all = ['a', 'b', 'c', 'd'].map((x) => message({ endpoint: `https://web.push.apple.com/${x}` }))
  expect(await (await ask(all)).json()).toEqual({ gone: [all[0].endpoint, all[1].endpoint], failed: [all[2].endpoint, all[3].endpoint] })
})

test('the logs never say what the reminder is about, nor where it goes', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  send.mockReset().mockRejectedValue(failing(403))
  await ask([message()])
  expect(log).toHaveBeenCalled()
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/Remédio|abc/)
})

test('a body that is not a list of messages is refused', async () => {
  for (const bad of ['{', {}, [{ endpoint: phone }], Array.from({ length: 101 }, () => message())]) expect((await ask(bad)).status).toBe(400)
})

test('the real sender signs and encrypts, all the way to the door', async () => {
  const keys = generateVAPIDKeys()
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', keys.publicKey)
  vi.stubEnv('VAPID_PRIVATE_KEY', keys.privateKey)
  const p256dh = createECDH('prime256v1').generateKeys('base64url')
  const to = { endpoint: 'https://127.0.0.1:1/x', keys: { p256dh, auth: randomBytes(16).toString('base64url') } }
  // Nobody answers there, and that is the only thing that goes wrong.
  await expect(deliver(to, '{}')).rejects.toMatchObject({ code: 'ECONNREFUSED' })
  vi.unstubAllEnvs()
})
