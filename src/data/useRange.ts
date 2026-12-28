import { useCallback, useEffect, useRef, useState } from 'react'
import { applyToRange, type Range } from '../core/series'
import type { Change } from '../core/types'
import { loadRange } from './calendar'
import { saveChanges } from './day'
import { DataError } from './errors'

/** What is on the calendar between two dates. Changes show at once, and the saved version is read again after each one. */
export function useRange(from: string, to: string) {
  const [range, setRange] = useState<Range | null>(null)
  const [trouble, setTrouble] = useState<'offline' | 'failed' | null>(null)
  const asked = useRef(0)
  const latest = useRef<Range | null>(null)
  const show = useCallback((next: Range | null) => {
    latest.current = next
    setRange(next)
  }, [])

  const reload = useCallback(async () => {
    const mine = ++asked.current
    try {
      const loaded = await loadRange(from, to)
      if (mine !== asked.current) return
      show(loaded)
      setTrouble(null)
    } catch (error) {
      if (mine === asked.current) setTrouble(error instanceof DataError && error.kind === 'offline' ? 'offline' : 'failed')
    }
  }, [from, to, show])

  useEffect(() => {
    void reload()
    const wake = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      asked.current++
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [reload])

  const save = useCallback(async (changes: Change[], options?: { undo?: boolean }) => {
    if (!changes.length) return
    asked.current++
    const before = latest.current
    show(before && applyToRange(before, changes))
    try {
      await saveChanges(changes, options)
    } catch (error) {
      show(before)
      await reload()
      throw error
    }
    await reload()
  }, [reload, show])

  return { range, trouble, reload, save }
}
