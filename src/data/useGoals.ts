import { useCallback, useEffect, useState } from 'react'
import type { Goal } from '../core/types'
import * as api from './blocks'
import { put, useSaving } from './useSaving'

/** The goals, and how many steps each one had on other days. */
export function useGoals(date: string) {
  const [goals, setGoals] = useState<Goal[]>([])
  const [steps, setSteps] = useState<Record<string, number>>({})
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const { attempt, after, problem } = useSaving()

  const reload = useCallback(() => after(async () => {
    try {
      const loaded = await api.loadGoals()
      setGoals(loaded)
      setReady(true)
      setFailed(false)
      setSteps(Object.fromEntries(await Promise.all(loaded.map(async (g) => [g.id, await api.countSteps(g.id, date)] as const))))
    } catch {
      setFailed(true)
    }
  }), [after, date])
  useEffect(() => reload(), [reload])

  const save = (goal: Goal) => {
    const old = goals.find((g) => g.id === goal.id)
    setGoals((all) => put(all, goal))
    return attempt(() => api.saveGoal(goal), () => setGoals((all) => (old ? put(all, old) : all.filter((g) => g.id !== goal.id))))
  }
  const remove = (goal: Goal) => {
    setGoals((all) => all.filter((g) => g.id !== goal.id))
    return attempt(() => api.removeGoal(goal.id), () => setGoals((all) => [...all, goal]))
  }

  return { goals, steps, ready, failed, reload, save, remove, problem }
}
