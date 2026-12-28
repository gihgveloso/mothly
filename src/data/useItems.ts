import { useCallback, useEffect, useState } from 'react'
import type { ListItem } from '../core/types'
import * as api from './blocks'
import { DataError } from './errors'
import { put, useSaving } from './useSaving'

/** The notes, which are also what is in My lists. */
export function useItems() {
  const [items, setItems] = useState<ListItem[]>([])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const { attempt, after, problem } = useSaving()

  /** Also after a sentence, or its undo, changed the lists in the database. */
  const reload = useCallback(() => after(() => api.loadItems().then(
    (loaded) => {
      setItems(loaded)
      setReady(true)
      setFailed(false)
    },
    () => setFailed(true),
  )), [after])

  useEffect(() => {
    reload()
    const wake = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [reload])

  const dated = (id: string, updatedAt: string | undefined) => {
    if (updatedAt) setItems((all) => all.map((i) => (i.id === id ? { ...i, updatedAt } : i)))
  }

  /** Something new, or something just deleted that comes back. */
  const add = (item: ListItem) => {
    setItems((all) => [...all, item])
    return attempt(async () => dated(item.id, await api.saveItem(item)), () => setItems((all) => all.filter((i) => i.id !== item.id)))
  }
  const tick = (item: ListItem) => {
    const next = { ...item, done: !item.done }
    setItems((all) => put(all, next))
    return attempt(async () => dated(item.id, await api.tickItem(item.id, next.done)), () => setItems((all) => all.map((i) => (i.id === item.id ? item : i))))
  }
  /** `seen` is the note as it was opened. If it changed elsewhere since, both versions stay and `onBoth` hears about it. */
  const save = (item: ListItem, seen: ListItem, onBoth: () => void) => {
    setItems((all) => put(all, item))
    return attempt(
      async () => {
        try {
          dated(item.id, await api.saveItem(item, seen.updatedAt))
        } catch (error) {
          if (!(error instanceof DataError && error.kind === 'conflict')) throw error
          await api.saveItem({ ...item, id: crypto.randomUUID() })
          setItems(await api.loadItems())
          onBoth()
        }
      },
      () => setItems((all) => all.map((i) => (i.id === item.id ? seen : i))),
    )
  }
  const remove = (item: ListItem) => {
    setItems((all) => all.filter((i) => i.id !== item.id))
    return attempt(() => api.removeItem(item.id), () => setItems((all) => [...all, item]))
  }

  return { items, ready, failed, reload, add, tick, save, remove, problem }
}
export type Items = ReturnType<typeof useItems>
