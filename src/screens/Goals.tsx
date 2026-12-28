import { useState } from 'react'
import { art } from '../art'
import { GoalCard, stepTask } from '../components/GoalCard'
import { GoalSheet, goalYear, newGoal } from '../components/GoalSheet'
import { Icon } from '../components/Icon'
import { Toast, type Notice } from '../components/Toast'
import { applyActions, undoChanges } from '../core/apply'
import { localDate } from '../core/date'
import type { Change, DayState, Goal, Task } from '../core/types'
import { count } from '../core/words'
import { saveProblem } from '../data/errors'
import { useDay } from '../data/useDay'
import { useGoals } from '../data/useGoals'
import { useNow } from '../data/useNow'

export function Goals() {
  const now = useNow()
  const today = localDate(now)
  const { state, commit, offline } = useDay(today)
  const { goals, steps, ready, failed, reload, save, remove, problem } = useGoals(today)
  const [year, setYear] = useState(() => goalYear(today))
  const [editing, setEditing] = useState<Goal | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [trouble, setTrouble] = useState('')

  async function change(input: (s: DayState) => Change[], text?: string) {
    setTrouble('')
    setNotice(null)
    try {
      const changes = await commit(input)
      if (text && changes.length) setNotice({ text, undo: () => void commit((s) => undoChanges(s, changes), { undo: true }).catch((e: unknown) => setTrouble(saveProblem(e))) })
    } catch (error) {
      setTrouble(saveProblem(error))
    }
  }
  const stepOf = (goal: Goal) => state?.tasks.find((t) => t.goalId === goal.id)
  const put = (goal: Goal) => change((s) => (s.tasks.some((t) => t.goalId === goal.id) ? [] : [{ table: 'tasks', before: null, after: stepTask(goal, s.date) }]), `${goal.step} is in your day`)
  const toggle = (task: Task) => change((s) => applyActions(s, [{ type: task.done ? 'uncomplete_task' : 'complete_task', taskId: task.id }], now, () => crypto.randomUUID()).changes)

  const first = Number(today.slice(0, 4))
  const years = [...new Set([...goals.map((g) => g.year), first, first + 1])].sort()
  const mine = goals.filter((g) => g.year === year)
  const reached = mine.filter((g) => g.doneOn)
  const going = mine.filter((g) => !g.doneOn)
  const cards = (list: Goal[]) => (
    <div className="folders">
      {list.map((g) => (
        <article key={g.id} className="card goal" aria-label={g.title} data-reached={Boolean(g.doneOn)}>
          <GoalCard goal={g} task={stepOf(g)} steps={(steps[g.id] ?? 0) + Number(stepOf(g)?.done ?? false)} onPut={put} onToggle={toggle} onEdit={setEditing} />
        </article>
      ))}
    </div>
  )

  return (
    <div className="stack loose notes-page" aria-busy={!ready && !failed}>
      <header className="row between">
        <div>
          <p className="soft">{ready && (mine.length ? `${count(mine.length, 'goal')}${reached.length ? `, ${reached.length} reached` : ''}` : 'One small step at a time')}</p>
          <h1>{`Goals for ${year}`}</h1>
        </div>
        <button type="button" className="primary small" onClick={() => setEditing(newGoal(year))}>
          <Icon name="Plus" /> New goal
        </button>
      </header>
      <div className="layers" role="group" aria-label="Year">
        {years.map((y) => (
          <button key={y} type="button" className="chip" aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>
        ))}
      </div>

      {(failed || offline) && (
        <div className="notice row between">
          <p>Your goals need a connection to load and to be saved.</p>
          <button type="button" className="quiet" onClick={reload}>Try again</button>
        </div>
      )}
      {ready && !mine.length && (
        <div className="empty card">
          <img src={art('lumi-goals')} alt="" />
          <p>What you want this year, why it matters, and one step small enough for any day.</p>
        </div>
      )}
      {going.length > 0 && cards(going)}
      {reached.length > 0 && (
        <>
          <h2>You got there</h2>
          {cards(reached)}
        </>
      )}

      <Toast problem={problem || trouble} notice={notice} onDismiss={() => setNotice(null)} />
      {editing && (
        <GoalSheet
          key={editing.id}
          goal={editing}
          today={today}
          isNew={!goals.some((g) => g.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(g) => {
            void save(g)
            setYear(g.year)
            setEditing(null)
            if (g.doneOn && !editing.doneOn) setNotice({ text: `You got there: ${g.title}`, undo: () => void save(editing) })
          }}
          onRemove={() => {
            void remove(editing)
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
