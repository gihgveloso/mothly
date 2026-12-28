import { useState, type FormEvent } from 'react'
import { MEALS, type Meal, type MealTimes } from '../core/types'
import { saveProblem } from '../data/errors'
import { Sheet } from './Sheet'

/** When the meals and bedtime are. What goes with them follows. */
export function MealsSheet({ meals, onSave, onClose }: { meals: MealTimes; onSave(meals: MealTimes): Promise<void>; onClose(): void }) {
  const [draft, setDraft] = useState(meals)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setProblem('')
    try {
      await onSave(draft)
      onClose()
    } catch (error) {
      setProblem(saveProblem(error))
      setBusy(false)
    }
  }
  return (
    <Sheet title="Meals and bedtime" onClose={onClose}>
      <form className="stack loose" onSubmit={submit}>
        <p className="soft">What goes with a meal follows it, from tomorrow. Today stays as it is.</p>
        <div className="pair">
          {(Object.keys(MEALS) as Meal[]).map((meal) => (
            <label key={meal}>
              {MEALS[meal]}
              <input type="time" required value={draft[meal]} onChange={(e) => e.target.value && setDraft({ ...draft, [meal]: e.target.value })} />
            </label>
          ))}
        </div>
        {problem && <p role="alert" className="notice">{problem}</p>}
        <button className="primary" disabled={busy}>Save</button>
      </form>
    </Sheet>
  )
}
