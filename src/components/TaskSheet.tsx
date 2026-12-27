import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Task } from '../core/types'

export const newTask = (date: string): Task => ({
  id: crypto.randomUUID(), date, title: '', time: null, durationMin: 30, kind: 'flexible',
  windowStart: null, windowEnd: null, done: false, routineId: null,
})

interface Props {
  task: Task
  isNew: boolean
  onSave(task: Task): void
  onDelete(): void
  onClose(): void
}

export function TaskSheet({ task, isNew, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState(task)
  const box = useRef<HTMLDialogElement>(null)
  const edit = (change: Partial<Task>) => setDraft({ ...draft, ...change })
  const title = isNew ? 'New task' : 'Edit task'

  useEffect(() => {
    const dialog = box.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    const name = draft.title.trim()
    if (!name) return
    onSave({
      ...draft,
      title: name,
      windowEnd: draft.kind === 'flexible' ? draft.windowEnd : null,
      routineId: draft.date === task.date ? draft.routineId : null,
    })
  }

  return (
    <dialog ref={box} className="sheet" aria-label={title} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2>{title}</h2>
        <label>
          What
          <input value={draft.title} maxLength={200} required onChange={(e) => edit({ title: e.target.value })} />
        </label>
        <div className="pair">
          <label>
            Day
            <input type="date" required value={draft.date} onChange={(e) => e.target.value && edit({ date: e.target.value })} />
          </label>
          <label>
            Time
            <input type="time" value={draft.time ?? ''} onChange={(e) => edit({ time: e.target.value || null })} />
          </label>
        </div>
        <div className="pair">
          <label>
            Minutes
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              required
              value={draft.durationMin || ''}
              onChange={(e) => edit({ durationMin: Math.round(Number(e.target.value)) })}
            />
          </label>
          {draft.kind === 'flexible' && (
            <label>
              Finish by
              <input type="time" value={draft.windowEnd ?? ''} onChange={(e) => edit({ windowEnd: e.target.value || null })} />
            </label>
          )}
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.kind === 'fixed'}
            onChange={(e) => edit({ kind: e.target.checked ? 'fixed' : 'flexible' })}
          />
          Never move or skip it
        </label>
        <button className="primary">{isNew ? 'Add task' : 'Save changes'}</button>
        <div className="row between">
          <button type="button" className="quiet" onClick={onClose}>
            Cancel
          </button>
          {!isNew && (
            <button type="button" className="quiet" onClick={onDelete}>
              Delete task
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
