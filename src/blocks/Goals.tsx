import { useState } from 'react'
import { GoalCard, type GoalDay } from '../components/GoalCard'
import { GoalSheet, goalYear, newGoal } from '../components/GoalSheet'
import { Icon } from '../components/Icon'
import type { Goal } from '../core/types'
import { AddButton, Block } from './Block'

interface Props {
  goals: Goal[]
  today: string
  dayOf(goal: Goal): GoalDay
  onSave(goal: Goal): void
  onRemove(goal: Goal): void
}

export function Goals({ goals, today, dayOf, onSave, onRemove }: Props) {
  const [editing, setEditing] = useState<Goal | null>(null)
  const write = () => setEditing(newGoal(goalYear(today)))
  const open = goals.filter((g) => !g.doneOn)
  return (
    <Block id="goals" side={<AddButton label="Add a goal" onClick={write} />}>
      {open.length ? (
        <ul className="goals">
          {open.map((g) => (
            <li key={g.id}><GoalCard goal={g} {...dayOf(g)} onEdit={setEditing} /></li>
          ))}
        </ul>
      ) : (
        <>
          <p className="soft">Something you want this year, why it matters, and what you’ll do when it gets hard.</p>
          <button type="button" className="secondary small" onClick={write}>
            <Icon name="Plus" /> {goals.length ? 'Write another one' : 'Write the first one'}
          </button>
        </>
      )}
      {editing && (
        <GoalSheet
          key={editing.id}
          goal={editing}
          today={today}
          isNew={!goals.some((g) => g.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(g) => {
            onSave(g)
            setEditing(null)
          }}
          onRemove={() => {
            onRemove(editing)
            setEditing(null)
          }}
        />
      )}
    </Block>
  )
}
