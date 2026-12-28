import { useEffect, useRef, useState } from 'react'
import { readSettings, weekOf, type Settings } from '../core/blocks'
import { addDays } from '../core/date'
import type { Extras } from '../core/types'
import * as api from './blocks'
import type { DayGlance } from './blocks'
import { DataError } from './errors'
import { readLocal, writeLocal } from './storage'
import { useSaving } from './useSaving'

export const SETTINGS = 'settings'

/** What the blocks need besides the day itself, which useDay keeps. Changes show at once and go back if they could not be saved. */
export function useBlocks(date: string) {
  const [settings, setSettings] = useState<Settings>(() => readSettings(readLocal(SETTINGS)))
  const [glances, setGlances] = useState<DayGlance[]>([])
  const [days, setDays] = useState<Extras[]>([])
  const { attempt, problem, needsSetup, setNeedsSetup } = useSaving()
  const latest = useRef({ settings })
  latest.current = { settings }

  useEffect(() => {
    let alive = true
    const week = weekOf(date)
    const from = [week[0], addDays(date, -6)].sort()[0]
    const missing = (error: unknown) => {
      if (alive && error instanceof DataError && error.kind === 'setup') setNeedsSetup(true)
    }
    const show = <T,>(set: (value: T) => void) => (value: T) => {
      if (alive) set(value)
    }
    api.loadGlances(from, week[6]).then(show(setGlances), () => {})
    api.loadExtras(from, week[6]).then(show(setDays), missing)
    return () => {
      alive = false
    }
  }, [date, setNeedsSetup])

  useEffect(() => {
    let alive = true
    api.loadSettings().then(
      (loaded) => {
        if (!alive) return
        setSettings(loaded)
        writeLocal(SETTINGS, loaded)
      },
      () => {},
    )
    return () => {
      alive = false
    }
  }, [])

  const changeSettings = (edit: Partial<Settings>) => {
    const before = latest.current.settings
    const after = { ...before, ...edit }
    latest.current.settings = after
    setSettings(after)
    writeLocal(SETTINGS, after)
    return attempt(
      () => api.saveSettings(after),
      () => {
        setSettings(before)
        writeLocal(SETTINGS, before)
      },
    )
  }

  return { settings, changeSettings, glances, days, needsSetup, problem }
}
export type Blocks = ReturnType<typeof useBlocks>
