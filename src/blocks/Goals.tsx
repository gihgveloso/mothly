import { useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Sheet } from '../components/Sheet'
import type { Goal } from '../data/blocks'
import { AddButton, Block } from './Block'

const blank = (): Goal => ({ id: crypto.randomUUID(), title: '', why: '', ifText: '', thenText: '' })

interface Props {
  goals: Goal[]
  onSave(goal: Goal): void
  onRemove(id: string): void
}

export function Goals({ goals, onSave, onRemove }: Props) {
  const [editing, setEditing] = useState<Goal | null>(null)
  return (
    <Block id="goals" side={<AddButton label="Add a goal" onClick={() => setEditing(blank())} />}>
      {goals.length ? (
        <ul className="goals">
          {goals.map((g) => (
            <li key={g.id}>
              <div className="row between">
                <h3>{g.title}</h3>
                <button type="button" className="ask" aria-label={`Edit ${g.title}`} onClick={() => setEditing(g)}>
                  …
                </button>
              </div>
              {g.why ? (
                <p className="soft">{`Why: ${g.why}`}</p>
              ) : (
                <button type="button" className="link" onClick={() => setEditing(g)}>
                  Why does it matter to you?
                </button>
              )}
              {g.ifText && g.thenText && (
                <p>
                  <b>If</b> {g.ifText}, <b>then</b> {g.thenText}
                </p>
              )}
              {!(g.ifText && g.thenText) && g.why && (
                <button type="button" className="link" onClick={() => setEditing(g)}>
                  Make a plan for the hard days
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="soft">Something you want this year, why it matters, and what you’ll do when it gets hard.</p>
          <button type="button" className="secondary small" onClick={() => setEditing(blank())}>
            <Icon name="Plus" /> Write the first one
          </button>
        </>
      )}
      {editing && (
        <GoalSheet
          key={editing.id}
          goal={editing}
          isNew={!goals.some((g) => g.id === editing.id)}
          onClose={() => setEditing(null)}
          onSave={(g) => {
            onSave(g)
            setEditing(null)
          }}
          onRemove={() => {
            onRemove(editing.id)
            setEditing(null)
          }}
        />
      )}
    </Block>
  )
}

function GoalSheet({ goal, isNew, onClose, onSave, onRemove }: { goal: Goal; isNew: boolean; onClose(): void; onSave(goal: Goal): void; onRemove(): void }) {
  const [draft, setDraft] = useState(goal)
  const edit = (change: Partial<Goal>) => setDraft({ ...draft, ...change })
  function submit(event: FormEvent) {
    event.preventDefault()
    const clean = { ...draft, title: draft.title.trim(), why: draft.why.trim(), ifText: draft.ifText.trim(), thenText: draft.thenText.trim() }
    if (clean.title) onSave(clean)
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
          If this gets in the way
          <input maxLength={500} placeholder="I get home too tired" value={draft.ifText} onChange={(e) => edit({ ifText: e.target.value })} />
        </label>
        <label>
          Then I’ll do this
          <input maxLength={500} placeholder="I do ten minutes and stop there" value={draft.thenText} onChange={(e) => edit({ thenText: e.target.value })} />
        </label>
        <button className="primary">{isNew ? 'Add goal' : 'Save goal'}</button>
        {!isNew && (
          <button type="button" className="quiet" onClick={onRemove}>
            Delete goal
          </button>
        )}
      </form>
    </Sheet>
  )
}
