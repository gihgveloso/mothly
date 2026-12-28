import { useCallback, useEffect, useRef, useState } from 'react'
import { applyChanges, undoChanges } from '../core/apply'
import { noExtras, type Change, type DayState } from '../core/types'
import { writeFirst } from '../core/series'
import { loadAhead } from './calendar'
import { loadDay, saveChanges } from './day'
import { DataError } from './errors'
import { readLocal, writeLocal } from './storage'

export const LAST_DAY = 'last-day'

/** The day kept on the device. The first version didn't keep the extras with it. */
function readLastDay(): DayState | null {
  const saved = readLocal<DayState>(LAST_DAY)
  return saved && { ...saved, extras: saved.extras ?? noExtras(saved.date) }
}

type ChangeInput = Change[] | ((state: DayState) => Change[])
export interface Day {
  state: DayState | null
  /** Shows the changes at once and saves them. If saving fails, takes them back and rejects. */
  commit(changes: ChangeInput, options?: { undo?: boolean }): Promise<Change[]>
  offline: boolean
  /** The day could not be opened and there is no saved copy to show. */
  failed: boolean
  reload(): Promise<void>
}

/** `isToday` opens the day and keeps a copy for when there is no connection; any other day is only looked at, with what is planned for it. */
export function useDay(date: string, isToday = true, isAhead = false): Day {
  const [state, setState] = useState<DayState | null>(() => {
    const saved = readLastDay()
    return saved?.date === date ? saved : null
  })
  const [offline, setOffline] = useState(false)
  const [failed, setFailed] = useState(false)
  const latest = useRef(state)
  /** On screen but not saved yet, oldest first. */
  const pending = useRef<Change[][]>([])
  const isOffline = useRef(false)
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const show = useCallback((next: DayState) => {
    latest.current = next
    setState(next)
  }, [])

  const fetchDay = useCallback(async () => {
    try {
      const loaded = await (isToday ? loadDay(date) : isAhead ? loadAhead(date) : loadDay(date, false))
      show(pending.current.reduce(applyChanges, loaded))
      if (isToday) writeLocal(LAST_DAY, loaded)
      isOffline.current = false
      setOffline(false)
      setFailed(false)
    } catch (error) {
      isOffline.current = error instanceof DataError && error.kind === 'offline'
      setOffline(isOffline.current)
      const saved = latest.current ?? readLastDay()
      if (saved) show(saved)
      else setFailed(true)
    }
  }, [date, isToday, isAhead, show])

  // Loads and saves run one at a time, so a reload never overwrites a change on its way.
  const enqueue = useCallback(<T,>(work: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(work)
    queue.current = next.catch(() => {})
    return next
  }, [])
  const reload = useCallback(() => enqueue(fetchDay), [enqueue, fetchDay])

  useEffect(() => {
    void reload()
    const wake = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    const lost = () => {
      isOffline.current = true
      setOffline(true)
    }
    window.addEventListener('online', wake)
    window.addEventListener('offline', lost)
    document.addEventListener('visibilitychange', wake)
    return () => {
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', lost)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [reload])

  const commit = useCallback(
    async (input: ChangeInput, { undo = false } = {}) => {
      if (!latest.current || isOffline.current) throw new DataError('offline', 'offline')
      const wanted = typeof input === 'function' ? input(latest.current) : input
      if (!wanted.length) return wanted
      const { first, changes } = writeFirst(wanted, () => crypto.randomUUID())
      const all = [...first, ...changes]
      show(applyChanges(latest.current, all))
      pending.current.push(all)
      const settle = () => {
        pending.current = pending.current.filter((c) => c !== all)
      }

      await enqueue(async () => {
        try {
          const leftAlone = await saveChanges(all, { undo })
          settle()
          if (leftAlone) await fetchDay()
          else if (latest.current && isToday) writeLocal(LAST_DAY, latest.current)
        } catch (error) {
          settle()
          if (latest.current) show(applyChanges(latest.current, undoChanges(latest.current, all)))
          if (first.length || (error instanceof DataError && error.kind === 'conflict')) await fetchDay()
          throw error
        }
      })
      // Without the writing down, so that undo goes back to what was planned instead of removing it.
      return changes
    },
    [enqueue, fetchDay, isToday, show],
  )

  return { state, commit, offline, failed, reload }
}
