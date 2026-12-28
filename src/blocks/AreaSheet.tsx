import { useEffect, useState, type FormEvent } from 'react'
import { RoutineFields, newRoutine, readyToSave } from '../components/RoutineEditor'
import { Sheet } from '../components/Sheet'
import type { Area } from '../core/blocks'
import { loadRoutines, saveRoutines, type Routine } from '../data/day'
import type { MealTimes } from '../core/types'
import { saveProblem } from '../data/errors'

const WORDS: Record<Area, { title: string; example: string; fixed: boolean }> = {
  meds: { title: 'Meds and supplements', example: 'Remédio da manhã', fixed: true },
  move: { title: 'Move my body', example: 'Pilates', fixed: false },
  sleep: { title: 'Sleep', example: 'Phone away', fixed: false },
}

interface Props {
  area: Area
  areas: Record<string, Area>
  meals: MealTimes
  onAreas(areas: Record<string, Area>): void
  /** A new routine also joins the day on screen. */
  onNew(routine: Routine): void
  onClose(): void
}

/** Which routines show up in a block, and a place to add one. */
export function AreaSheet({ area, areas, meals, onAreas, onNew, onClose }: Props) {
  const [routines, setRoutines] = useState<Routine[] | null>(null)
  // A new med reminds by itself, until it is told not to.
  const fresh = () => newRoutine(WORDS[area].fixed ? { kind: 'fixed', remindMin: 0 } : {})
  const [draft, setDraft] = useState(() => fresh())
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
    const routine = readyToSave(draft)
    if (!routine.title || busy) return
    setBusy(true)
    setProblem('')
    try {
      await saveRoutines([routine], [])
      onAreas({ ...areas, [routine.id]: area })
      onNew(routine)
      setRoutines([...(routines ?? []), routine])
      setDraft(fresh())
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
          <legend className="soft">Which of your routines belong here?</legend>
          {routines.map((r) => (
            <label key={r.id} className="check">
              <input type="checkbox" checked={areas[r.id] === area} onChange={(e) => toggle(r.id, e.target.checked)} />
              {r.title}
              {r.time && <small className="soft">{r.time}</small>}
            </label>
          ))}
        </fieldset>
      )}
      <form className="stack loose" onSubmit={add}>
        <h3>Add a new one</h3>
        <RoutineFields routine={draft} meals={meals} example={WORDS[area].example} onChange={(change) => setDraft({ ...draft, ...change })} />
        <button className="primary" disabled={busy || !draft.title.trim()}>Add it</button>
      </form>
      {problem && <p role="alert" className="notice">{problem}</p>}
    </Sheet>
  )
}
