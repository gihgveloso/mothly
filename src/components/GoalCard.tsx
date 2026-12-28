import type { Goal, Task } from '../core/types'
import { count, dayAndMonth } from '../core/words'
import { Icon } from './Icon'

export interface GoalDay {
  /** Its step on the day on screen, when it is there. */
  task: Task | undefined
  /** Steps taken so far, with this day. */
  steps: number
  onPut(goal: Goal): void
  onToggle(task: Task): void
}

export const stepTask = (goal: Goal, date: string): Task => ({
  id: crypto.randomUUID(), date, title: goal.step, time: null, durationMin: 15, kind: 'flexible',
  windowStart: null, windowEnd: null, done: false, routineId: null, life: null, seriesId: null, sourceUid: null, goalId: goal.id, remindMin: null,
})

interface Props extends GoalDay {
  goal: Goal
  onEdit(goal: Goal): void
}

export function GoalCard({ goal, task, steps, onPut, onToggle, onEdit }: Props) {
  const plan = goal.ifText && goal.thenText
  const missing = !goal.why ? 'Why does it matter to you?' : !goal.step ? 'Choose a small step' : !plan ? 'Make a plan for the hard days' : ''
  return (
    <>
      <div className="row between nowrap">
        <h3>{goal.title}</h3>
        <button type="button" className="ask" aria-label={`Edit ${goal.title}`} onClick={() => onEdit(goal)}>…</button>
      </div>
      {goal.doneOn && <p className="reached"><Icon name="Check" />{`Reached on ${dayAndMonth(goal.doneOn)}`}</p>}
      {goal.why && <p className="soft">{`Why: ${goal.why}`}</p>}
      {plan && <p><b>If</b> {goal.ifText}, <b>then</b> {goal.thenText}</p>}
      {!goal.doneOn && goal.step && (
        <div className="goal-step">
          {task ? (
            <label>
              <input type="checkbox" className="tick" checked={task.done} onChange={() => onToggle(task)} />
              <span>{task.title}<small>{task.done ? 'Done, that counts' : 'It’s in your day'}</small></span>
            </label>
          ) : (
            <>
              <span>{goal.step}</span>
              <button type="button" className="secondary small" onClick={() => onPut(goal)}>Put it in my day</button>
            </>
          )}
        </div>
      )}
      {steps > 0 && <small className="soft">{`${count(steps, 'step')} taken`}</small>}
      {!goal.doneOn && missing && <button type="button" className="link" onClick={() => onEdit(goal)}>{missing}</button>}
    </>
  )
}
