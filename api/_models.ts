const TOTAL = 25_000
const EACH = 12_000
const PAUSE = 1_000
/** Less than this is not enough for an answer. */
const WORTH_TRYING = 3_000

const NEXT_MODEL = [404, 429, 500, 502, 503, 504]

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Asks each model in the list (names separated by commas) until one answers.
 * The first one gets a second try, and everything ends within 25 seconds.
 */
export async function firstAnswer(
  list: string,
  call: (model: string, signal: AbortSignal) => Promise<string>,
): Promise<string> {
  const models = list.split(',').map((name) => name.trim()).filter(Boolean)
  const end = Date.now() + TOTAL
  let failure: unknown = new Error('GEMINI_MODEL is empty')

  for (const [i, model] of [...models, ...models.slice(0, 1)].entries()) {
    if (i > 0 && i === models.length) await wait(PAUSE)
    const left = end - Date.now()
    if (left < WORTH_TRYING) break
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), Math.min(EACH, left))
    try {
      return await call(model, stop.signal)
    } catch (error) {
      failure = error
      const status = (error as { status?: number }).status
      if (!stop.signal.aborted && status !== undefined && !NEXT_MODEL.includes(status)) throw error
      console.warn(`${model} did not answer (${stop.signal.aborted ? 'too slow' : (status ?? 'no connection')})`)
    } finally {
      clearTimeout(timer)
    }
  }
  throw failure
}
