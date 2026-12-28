import { useState, type FormEvent } from 'react'
import type { Goal } from '../core/types'
import { Sheet } from './Sheet'

/** In December the mind is already on the next year. */
export const goalYear = (today: string) => Number(today.slice(0, 4)) + (today.slice(5, 7) === '12' ? 1 : 0)
export const newGoal = (year: number): Goal => ({ id: crypto.randomUUID(), title: '', why: '', ifText: '', thenText: '', year, step: '', doneOn: null })

interface Props {
  goal: Goal
  isNew: boolean
  today: string
  onClose(): void
  onSave(goal: Goal): void
  onRemove(): void
}

export function GoalSheet({ goal, isNew, today, onClose, onSave, onRemove }: Props) {
  const [draft, setDraft] = useState(goal)
  const [removing, setRemoving] = useState(false)
  const edit = (change: Partial<Goal>) => setDraft({ ...draft, ...change })
  const first = Number(today.slice(0, 4))
  const years = [...new Set([goal.year, first, first + 1])].sort()
  function clean(): Goal {
    return { ...draft, title: draft.title.trim(), why: draft.why.trim(), ifText: draft.ifText.trim(), thenText: draft.thenText.trim(), step: draft.step.trim() }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (clean().title) onSave(clean())
  }
  return (
    <Sheet title={isNew ? 'New goal' : 'Edit goal'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>
          What I want
          <input required maxLength={200} value={draft.title} onChange={(e) => edit({ title: e.target.value })} />
        </label>
        <label>
          Why it matters to me
          <input maxLength={500} value={draft.why} onChange={(e) => edit({ why: e.target.value })} />
        </label>
        <label>
          A small step for any day
          <input maxLength={200} placeholder="Ten minutes of French" value={draft.step} onChange={(e) => edit({ step: e.target.value })} />
        </label>
        <label>
          If this gets in the way
          <input maxLength={500} placeholder="I get home too tired" value={draft.ifText} onChange={(e) => edit({ ifText: e.target.value })} />
        </label>
        <label>
          Then I’ll do this
          <input maxLength={500} placeholder="I do ten minutes and stop there" value={draft.thenText} onChange={(e) => edit({ thenText: e.target.value })} />
        </label>
        <fieldset>
          <legend>Year</legend>
          <div className="row">
            {years.map((year) => (
              <label key={year} className="chip">
                <input type="radio" name="year" checked={draft.year === year} onChange={() => edit({ year })} />
                {year}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="primary">{isNew ? 'Add goal' : 'Save goal'}</button>
        {!isNew && !removing && (
          <div className="row between">
            <button type="button" className="quiet" onClick={() => clean().title && onSave({ ...clean(), doneOn: goal.doneOn ? null : today })}>
              {goal.doneOn ? 'I’m still on it' : 'I got there'}
            </button>
            <button type="button" className="quiet" onClick={() => setRemoving(true)}>Delete goal</button>
          </div>
        )}
        {removing && (
          <div className="notice stack tight" role="alert">
            <p>Delete this goal? The steps you took stay in their days.</p>
            <div className="row">
              <button type="button" className="secondary small" onClick={onRemove}>Delete it</button>
              <button type="button" className="quiet" onClick={() => setRemoving(false)}>Keep it</button>
            </div>
          </div>
        )}
      </form>
    </Sheet>
  )
}
