import { createHash, timingSafeEqual } from 'node:crypto'
import { sendNotification } from 'web-push'
import { z } from 'zod'

const messages = z.array(z.object({
  endpoint: z.string().max(1000),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(200),
  title: z.string().max(200),
  body: z.string().max(200),
  tag: z.string().max(64),
})).max(100)

interface Subscription { endpoint: string; keys: { p256dh: string; auth: string } }
interface Services {
  /** Fails with the status that the push service answered. */
  send(to: Subscription, payload: string): Promise<unknown>
  secret(): string
}

/** Where the phones and browsers keep their mailboxes. Nothing else is ever called from here. */
export function knownAddress(address: string): boolean {
  if (!URL.canParse(address)) return false
  const { protocol, hostname, port, username, password } = new URL(address)
  if (protocol !== 'https:' || port || username || password) return false
  return hostname === 'fcm.googleapis.com' || ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'].some((end) => hostname.endsWith(end))
}

const digest = (text: string) => createHash('sha256').update(text).digest()
const json = (status: number, body: object) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

export function createHandler({ send, secret }: Services) {
  /** Only the database calls this, once a minute at most. It learns which devices are gone and which to try again. */
  return async function POST(request: Request): Promise<Response> {
    const expected = secret()
    if (!expected || !timingSafeEqual(digest(request.headers.get('x-push-secret') ?? ''), digest(expected))) return json(401, { error: 'not_allowed' })
    const body = messages.safeParse(await request.json().catch(() => null))
    if (!body.success) return json(400, { error: 'bad_request' })

    const gone: string[] = []
    const failed: string[] = []
    await Promise.all(body.data.map(async ({ endpoint, p256dh, auth, ...text }) => {
      if (!knownAddress(endpoint)) return gone.push(endpoint)
      try {
        await send({ endpoint, keys: { p256dh, auth } }, JSON.stringify(text))
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        // The status only: what the reminder says, and to whom, stays out of the logs.
        console.error('push failed', status ?? 'no answer')
        if (status === 404 || status === 410) gone.push(endpoint)
        else failed.push(endpoint)
      }
    }))
    return json(200, { gone, failed })
  }
}

export const deliver: Services['send'] = (to, payload) => sendNotification(to, payload, {
  vapidDetails: {
    // Who to look for if something goes wrong with these messages.
    subject: 'https://github.com/gihgveloso/mothly',
    publicKey: process.env.VITE_VAPID_PUBLIC_KEY ?? '',
    privateKey: process.env.VAPID_PRIVATE_KEY ?? '',
  },
  // After ten minutes it is no longer worth ringing.
  TTL: 600,
  urgency: 'high',
  timeout: 8000,
})

export const POST = createHandler({ send: deliver, secret: () => process.env.PUSH_SECRET ?? '' })
