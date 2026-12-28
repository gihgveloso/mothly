import { useEffect, useState, type FormEvent } from 'react'
import { newRoutine } from '../components/RoutineEditor'
import { Sheet } from '../components/Sheet'
import type { Area } from '../core/blocks'
import { loadRoutines, saveRoutines, type Routine } from '../data/day'
import { saveProblem } from '../data/errors'

const WORDS: Record<Area, { title: string; example: string; fixed: boolean }> = {
  meds: { title: 'Meds and supplements', example: 'Remédio da manhã', fixed: true },
  move: { title: 'Move my body', example: 'Pilates', fixed: false },
  sleep: { title: 'Sleep', example: 'Phone away', fixed: false },
}

interface Props {
  area: Area
  areas: Record<string, Area>
  onAreas(areas: Record<string, Area>): void
  /** A new routine also joins the day on screen. */
  onNew(routine: Routine): void
  onClose(): void
}

/** Which daily routines show up in a block, and a place to add one. */
export function AreaSheet({ area, areas, onAreas, onNew, onClose }: Props) {
  const [routines, setRoutines] = useState<Routine[] | null>(null)
  const [draft, setDraft] = useState(() => newRoutine({ kind: WORDS[area].fixed ? 'fixed' : 'flexible' }))
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    loadRoutines().then((r) => alive && setRoutines(r), () => alive && setProblem('Your routines didn’t load. Close this and try again.'))
    return () => {
      alive = false
    }
  }, [])

  function toggle(id: string, on: boolean) {
    const { [id]: _, ...rest } = areas
    onAreas(on ? { ...rest, [id]: area } : rest)
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const routine = { ...draft, title: draft.title.trim() }
    if (!routine.title || busy) return
    setBusy(true)
    setProblem('')
    try {
      await saveRoutines([routine], [])
      onAreas({ ...areas, [routine.id]: area })
      onNew(routine)
      setRoutines([...(routines ?? []), routine])
      setDraft(newRoutine({ kind: draft.kind }))
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title={WORDS[area].title} onClose={onClose}>
      {routines && routines.length > 0 && (
        <fieldset className="pick-list">
          <legend className="soft">Which of your daily routines belong here?</legend>
          {routines.map((r) => (
            <label key={r.id} className="check">
              <input type="checkbox" checked={areas[r.id] === area} onChange={(e) => toggle(r.id, e.target.checked)} />
              {r.title}
              {r.time && <small className="soft">{r.time}</small>}
            </label>
          ))}
        </fieldset>
      )}
      <form className="stack" onSubmit={add}>
        <h3>Add a new one, every day</h3>
        <label>
          Name
          <input maxLength={200} placeholder={WORDS[area].example} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </label>
        <label>
          Time
          <input type="time" value={draft.time ?? ''} onChange={(e) => setDraft({ ...draft, time: e.target.value || null })} />
        </label>
        <label className="check">
          <input type="checkbox" checked={draft.kind === 'fixed'} onChange={(e) => setDraft({ ...draft, kind: e.target.checked ? 'fixed' : 'flexible' })} />
          Never move or skip it
        </label>
        <button className="primary" disabled={busy || !draft.title.trim()}>Add it</button>
      </form>
      {problem && <p role="alert" className="notice">{problem}</p>}
    </Sheet>
  )
}
