import { useId, useState, type FormEvent } from 'react'
import type { Routine } from '../data/day'
import { saveProblem } from '../data/errors'
import { daysInWords } from '../core/series'
import { ALL_DAYS } from '../core/types'
import { DayPicker } from './DayPicker'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

export const newRoutine = (over: Partial<Routine> = {}): Routine => ({
  id: crypto.randomUUID(),
  title: '',
  time: null,
  durationMin: 10,
  kind: 'flexible',
  weekdays: ALL_DAYS,
  ...over,
})

const LENGTHS = [5, 10, 15, 20, 30, 40, 50, 60, 90, 120]
const byTime = (a: Routine, b: Routine) => (a.time ?? '99').localeCompare(b.time ?? '99')

/** The questions about one routine. */
export function RoutineFields({ routine, example, onChange }: { routine: Routine; example: string; onChange(change: Partial<Routine>): void }) {
  const { title, time, durationMin, kind, weekdays } = routine
  const name = useId()
  return (
    <>
      <label>
        Name
        <input maxLength={200} placeholder={example} value={title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <fieldset className="stack tight">
        <legend>When</legend>
        <div className="choices two">
          <label className="chip">
            <input type="radio" name={`${name}-when`} checked={time === null} onChange={() => onChange({ time: null })} />
            Any time
          </label>
          <label className="chip">
            <input type="radio" name={`${name}-when`} checked={time !== null} onChange={() => onChange({ time: time ?? '08:00' })} />
            At a time
          </label>
        </div>
        {time !== null && (
          <input type="time" aria-label="Time" required value={time} onChange={(e) => e.target.value && onChange({ time: e.target.value })} />
        )}
      </fieldset>
      <fieldset>
        <legend>Which days</legend>
        <DayPicker value={weekdays} onChange={(days) => onChange({ weekdays: days })} />
      </fieldset>
      <fieldset>
        <legend>How many minutes</legend>
        <div className="choices five">
          {[...new Set([...LENGTHS, durationMin])].sort((a, b) => a - b).map((m) => (
            <label key={m} className="chip">
              <input type="radio" name={`${name}-length`} aria-label={`${m} min`} checked={durationMin === m} onChange={() => onChange({ durationMin: m })} />
              {m}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="switch-row">
        <span>
          Never move or skip it
          <small className="soft">It keeps its time when the day changes.</small>
        </span>
        <input type="checkbox" role="switch" checked={kind === 'fixed'} onChange={(e) => onChange({ kind: e.target.checked ? 'fixed' : 'flexible' })} />
      </label>
    </>
  )
}

interface Props {
  routines: Routine[]
  onSave(routine: Routine, isNew: boolean): Promise<void> | void
  onRemove(id: string): Promise<void> | void
}

/** The routines, one line each. A line opens to be changed. */
export function RoutineEditor({ routines, onSave, onRemove }: Props) {
  const [open, setOpen] = useState<{ routine: Routine; isNew: boolean } | null>(null)
  return (
    <div className="stack">
      {routines.length > 0 && (
        <ul className="routines">
          {[...routines].sort(byTime).map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setOpen({ routine: r, isNew: false })}>
                <span className="dots">{r.time ?? <small>any</small>}</span>
                <span className="routine-title">
                  {r.title}
                  <small className="soft">
                    {daysInWords(r.weekdays)}, {r.durationMin} min
                    {r.kind === 'fixed' && <><Icon name="Lock" /> Stays put</>}
                  </small>
                </span>
                <Icon name="Next" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="secondary" onClick={() => setOpen({ routine: newRoutine(), isNew: true })}>
        <Icon name="Plus" />
        Add a routine
      </button>
      {open && <RoutineSheet key={open.routine.id} {...open} onSave={onSave} onRemove={onRemove} onClose={() => setOpen(null)} />}
    </div>
  )
}

function RoutineSheet({ routine, isNew, onSave, onRemove, onClose }: Omit<Props, 'routines'> & { routine: Routine; isNew: boolean; onClose(): void }) {
  const [draft, setDraft] = useState(routine)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function run(work: () => Promise<void> | void) {
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await work()
      onClose()
    } catch (error) {
      setProblem(saveProblem(error))
      setBusy(false)
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    // React passes this up to the form of the first questions, which must not move on.
    event.stopPropagation()
    const title = draft.title.trim()
    if (title) void run(() => onSave({ ...draft, title }, isNew))
  }

  return (
    <Sheet title={isNew ? 'New routine' : 'Edit routine'} onClose={onClose}>
      <form className="stack loose" onSubmit={submit}>
        <RoutineFields routine={draft} example="Name it your way" onChange={(change) => setDraft({ ...draft, ...change })} />
        {problem && <p role="alert" className="notice">{problem}</p>}
        <button className="primary" disabled={busy || !draft.title.trim()}>Save</button>
        {!isNew && (
          <button type="button" className="quiet" disabled={busy} onClick={() => run(() => onRemove(routine.id))}>
            Remove routine
          </button>
        )}
      </form>
    </Sheet>
  )
}
