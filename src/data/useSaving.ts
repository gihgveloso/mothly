import { useCallback, useRef, useState } from 'react'
import { DataError, saveProblem } from './errors'

/** Saves one thing at a time, so the last tap is the one that stays. What could not be saved goes back and is explained. */
export function useSaving() {
  const [problem, setProblem] = useState('')
  /** A table is not in the project yet. */
  const [needsSetup, setNeedsSetup] = useState(false)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const attempt = useCallback((work: () => Promise<unknown>, back: () => void) => {
    setProblem('')
    const run = queue.current.then(work).then(() => {}, (error: unknown) => {
      if (error instanceof DataError && error.kind === 'setup') setNeedsSetup(true)
      setProblem(saveProblem(error))
      back()
    })
    queue.current = run
    return run
  }, [])
  /** Waits for what is being saved, so that it is not covered by an older copy. */
  const after = useCallback((work: () => Promise<unknown>) => {
    queue.current = queue.current.then(work).catch(() => {})
  }, [])

  return { attempt, after, problem, needsSetup, setNeedsSetup }
}

/** Keeps a list on screen up to date with one that changed or is new. */
export const put = <T extends { id: string }>(all: T[], one: T): T[] => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [...all, one])
