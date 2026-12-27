export type Problem = 'offline' | 'conflict' | 'other'

export class DataError extends Error {
  readonly kind: Problem
  constructor(kind: Problem, message: string) {
    super(message)
    this.kind = kind
  }
}

export function toDataError(error: { message: string; code?: string }): DataError {
  if (error.code === 'PT409') return new DataError('conflict', error.message)
  const unreachable = globalThis.navigator?.onLine === false || /failed to fetch|load failed|networkerror|network request/i.test(error.message)
  return new DataError(unreachable && !error.code ? 'offline' : 'other', error.message)
}

/** What to tell the person when a change could not be saved. */
export function saveProblem(error: unknown): string {
  const kind = error instanceof DataError ? error.kind : 'other'
  if (kind === 'offline') return 'You’re offline, so this wasn’t saved. Try again when you’re connected.'
  if (kind === 'conflict') return 'This day changed on another device. Here’s the latest version, try again.'
  return 'This wasn’t saved. Try again in a moment.'
}
