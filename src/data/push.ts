import { ask } from './day'
import { readChoice, writeChoice, type Choice } from './reminding'
import { supabase } from './supabase'

/** missing: no key on this server. install: this browser only has them in the installed app. blocked: she said no before. */
export type Readiness = 'ready' | 'install' | 'blocked' | 'missing'

const publicKey = () => import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function readiness(): Readiness {
  if (!publicKey()) return 'missing'
  if (!('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) return 'install'
  return Notification.permission === 'denied' ? 'blocked' : 'ready'
}

const bytes = (base64url: string) => Uint8Array.from(atob(base64url.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

async function mailbox(): Promise<PushManager> {
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) throw new Error('no service worker yet')
  // Right after the first visit it may still be getting ready.
  await navigator.serviceWorker.ready
  return registration.pushManager
}
const subscribe = (at: PushManager) => at.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey()!) })

/** What goes to the database is only the address of this device, never anything about the day. */
async function writeDown(subscription: PushSubscription, { names }: Choice) {
  const { p256dh, auth } = subscription.toJSON().keys ?? {}
  await ask(supabase.from('push_devices').upsert({ endpoint: subscription.endpoint, p256dh, auth, tz: zone(), show_names: names }, { onConflict: 'endpoint' }))
}

/** Null when she said no, or didn't answer. */
export async function turnOn(): Promise<Choice | null> {
  // First of all, because the iPhone only lets a tap ask.
  if ((await Notification.requestPermission()) !== 'granted') return null
  const at = await mailbox()
  // A new address each time: an old one could belong to someone else who used this device.
  await (await at.getSubscription())?.unsubscribe()
  const choice = { on: true, names: readChoice()?.names ?? true }
  await writeDown(await subscribe(at), choice)
  writeChoice(choice)
  return choice
}

export async function turnOff(): Promise<void> {
  // Hidden names stay hidden if it is turned on again.
  const choice = readChoice()
  if (choice) writeChoice({ ...choice, on: false })
  if (readiness() === 'missing' || readiness() === 'install') return
  const subscription = await (await mailbox()).getSubscription()
  if (!subscription) return
  // Without its address a device receives nothing, and the database forgets it at the next reminder.
  await subscription.unsubscribe()
  await ask(supabase.from('push_devices').delete().eq('endpoint', subscription.endpoint)).catch(() => {})
}

/** This device as it is now, or null when its reminders are off. */
export async function currentDevice(): Promise<Choice | null> {
  const choice = readChoice()
  if (!choice?.on || readiness() !== 'ready' || Notification.permission !== 'granted') return null
  return (await (await mailbox()).getSubscription()) ? choice : null
}

export async function setNames(names: boolean): Promise<void> {
  const subscription = await (await mailbox()).getSubscription()
  if (!subscription) throw new Error('this device is off')
  await writeDown(subscription, { on: true, names })
  writeChoice({ on: true, names })
}

/** Where they were turned on, keeps the time zone right and puts back an address that the phone dropped. */
export async function keepDevice(): Promise<void> {
  const choice = readChoice()
  if (!choice?.on || readiness() !== 'ready' || Notification.permission !== 'granted') return
  const at = await mailbox()
  await writeDown((await at.getSubscription()) ?? (await subscribe(at)), choice)
}
