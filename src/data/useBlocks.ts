import { useCallback, useEffect, useRef, useState } from 'react'
import { readSettings, weekOf, type Settings } from '../core/blocks'
import { addDays } from '../core/date'
import * as api from './blocks'
import type { DayGlance, Extras, Goal, ListItem } from './blocks'
import { DataError, saveProblem } from './errors'
import { readLocal, writeLocal } from './storage'

export const SETTINGS = 'settings'

/** Everything the blocks need for one day. Changes show at once and go back if they could not be saved. */
export function useBlocks(date: string) {
  const [settings, setSettings] = useState<Settings>(() => readSettings(readLocal(SETTINGS)))
  const [glances, setGlances] = useState<DayGlance[]>([])
  const [days, setDays] = useState<Extras[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [items, setItems] = useState<ListItem[]>([])
  /** The tables of 002_blocks.sql are not in the project yet. */
  const [needsSetup, setNeedsSetup] = useState(false)
  const [problem, setProblem] = useState('')
  const latest = useRef({ settings, days })
  latest.current = { settings, days }
  const queue = useRef<Promise<unknown>>(Promise.resolve())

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
  }, [date])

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
    api.loadGoals().then((g) => alive && setGoals(g), () => {})
    api.loadItems().then((i) => alive && setItems(i), () => {})
    return () => {
      alive = false
    }
  }, [])

  /** One save at a time, so the last tap is the one that stays. */
  const attempt = useCallback((work: () => Promise<void>, back: () => void) => {
    setProblem('')
    const run = queue.current.then(work).catch((error: unknown) => {
      if (error instanceof DataError && error.kind === 'setup') setNeedsSetup(true)
      setProblem(saveProblem(error))
      back()
    })
    queue.current = run
    return run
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

  const extras = days.find((d) => d.date === date) ?? api.noExtras(date)
  const changeExtras = (edit: Partial<Extras>) => {
    const before = latest.current.days
    const after = { ...(before.find((d) => d.date === date) ?? api.noExtras(date)), ...edit }
    const next = [...before.filter((d) => d.date !== date), after]
    latest.current.days = next
    setDays(next)
    return attempt(() => api.saveExtras(after), () => setDays(before))
  }

  const saveGoal = (goal: Goal) => {
    const before = goals
    setGoals(before.some((g) => g.id === goal.id) ? before.map((g) => (g.id === goal.id ? goal : g)) : [...before, goal])
    return attempt(() => api.saveGoal(goal), () => setGoals(before))
  }
  const removeGoal = (id: string) => {
    const before = goals
    setGoals(before.filter((g) => g.id !== id))
    return attempt(() => api.removeGoal(id), () => setGoals(before))
  }

  const saveItem = (item: ListItem) => {
    const old = items.find((i) => i.id === item.id)
    setItems((all) => (old ? all.map((i) => (i.id === item.id ? item : i)) : [...all, item]))
    return attempt(
      () => api.saveItem(item),
      () => setItems((all) => (old ? all.map((i) => (i.id === item.id ? old : i)) : all.filter((i) => i.id !== item.id))),
    )
  }
  const removeItem = (item: ListItem) => {
    setItems((all) => all.filter((i) => i.id !== item.id))
    return attempt(() => api.removeItem(item.id), () => setItems((all) => [...all, item]))
  }

  return {
    settings, changeSettings, glances, days, extras, changeExtras, goals, saveGoal, removeGoal, items, saveItem, removeItem,
    needsSetup, problem, clearProblem: () => setProblem(''),
  }
}
export type Blocks = ReturnType<typeof useBlocks>
