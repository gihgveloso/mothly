import type { InterpretResult } from '../../api/_schema'
import { localTime } from '../core/date'
import type { Book, DayState } from '../core/types'
import { supabase } from './supabase'

export type { InterpretResult }
export type InterpretProblem = 'ai_unavailable' | 'offline' | 'signed_out' | 'not_allowed' | 'too_large'

export class InterpretError extends Error {
  readonly reason: InterpretProblem
  constructor(reason: InterpretProblem) {
    super(reason)
    this.reason = reason
  }
}

const BY_STATUS: Record<number, InterpretProblem> = { 401: 'signed_out', 403: 'not_allowed', 413: 'too_large' }

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function interpret(input: { text?: string; audio?: Blob }, state: DayState, lists: string[] = [], books: Book[] = []): Promise<InterpretResult> {
  const { data } = await supabase.auth.getSession()
  const body = {
    ...(input.text && { text: input.text }),
    ...(input.audio && { audio: { base64: await toBase64(input.audio), mime: 'audio/wav' } }),
    today: state.date,
    now: localTime(new Date()),
    tasks: state.tasks.map(({ id, title, time, date, done, kind, durationMin }) => ({ id, title, time, date, done, kind, durationMin })),
    // Also tells the server that this version knows what to do with pages, steps and lists.
    extras: { pages: state.extras.pages, steps: state.extras.steps },
    lists: lists.slice(0, 50),
    repeats: true,
    books: books.filter((b) => b.shelf === 'reading').slice(0, 20).map(({ id, title, page, pages }) => ({ id, title, page, pages })),
  }
  let response: Response
  try {
    response = await fetch('/api/interpret', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new InterpretError('offline')
  }
  if (!response.ok) throw new InterpretError(BY_STATUS[response.status] ?? 'ai_unavailable')
  return (await response.json()) as InterpretResult
}

export function interpretProblem(reason: InterpretProblem, spoken = false): string {
  const kept = spoken ? 'Your recording is still here' : 'Your sentence is still here'
  switch (reason) {
    case 'offline':
      return `You’re offline. ${kept}, send it when you’re connected.`
    case 'signed_out':
      return 'Your session ended. Sign out in Me and sign in again.'
    case 'not_allowed':
      return 'This account can’t use the AI yet. You can still do everything by hand.'
    case 'too_large':
      return 'That was too long. Try saying it in two parts.'
    case 'ai_unavailable':
      return `The AI isn’t answering right now. ${spoken ? kept : 'Your sentence is saved'}, and you can still do everything by hand.`
  }
}
