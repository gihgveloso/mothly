import { useEffect, useRef, useState, type FormEvent } from 'react'
import { weekdayOf, type Repeat, type Scope } from '../core/series'
import type { Series, Task } from '../core/types'
import { LifePicker } from './LifePicker'
import { RepeatFields } from './RepeatFields'
import { RemindField } from './RemindField'
import { Sheet } from './Sheet'

export const newTask = (date: string): Task => ({
  id: crypto.randomUUID(), date, title: '', time: null, durationMin: 30, kind: 'flexible',
  windowStart: null, windowEnd: null, done: false, routineId: null, life: null, seriesId: null, sourceUid: null, goalId: null, remindMin: null,
})

interface Props {
  task: Task
  isNew: boolean
  /** What it belongs to, when it repeats. */
  series?: Series | null
  onSave(task: Task, repeat: Repeat | null, scope: Scope): void
  onDelete(scope: Scope): void
  onClose(): void
}

const repeatOf = (s: Series | null | undefined): Repeat | null => (s ? { every: s.every, weekdays: s.weekdays, endsOn: s.endsOn, birthday: s.birthday } : null)

export function TaskSheet({ task, isNew, series, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState(task)
  const [repeat, setRepeat] = useState(() => repeatOf(series))
  /** Something that repeats: only this one, or the next ones too? */
  const [asking, setAsking] = useState<'save' | 'delete' | null>(null)
  const what = useRef<HTMLInputElement>(null)
  const edit = (change: Partial<Task>) => setDraft({ ...draft, ...change })
  const title = isNew ? 'New task' : 'Edit task'
  const birthday = repeat?.birthday ?? false

  useEffect(() => {
    if (isNew) what.current?.focus()
  }, [isNew])

  function changeDate(date: string) {
    if (!date) return
    // A weekly thing on its own day goes along to the new one.
    if (repeat?.every === 'week' && repeat.weekdays.join() === String(weekdayOf(draft.date))) setRepeat({ ...repeat, weekdays: [weekdayOf(date)] })
    edit({ date })
  }
  function changeBirthday(on: boolean) {
    setRepeat(on ? { every: 'year', weekdays: [], endsOn: null, birthday: true } : null)
    if (on) edit({ time: null, kind: 'fixed', life: draft.life ?? 'family' })
  }

  function save(scope: Scope) {
    const stays = draft.date === task.date
    onSave({
      ...draft,
      title: draft.title.trim(),
      remindMin: draft.time ? (draft.remindMin ?? null) : null,
      windowEnd: draft.kind === 'flexible' ? draft.windowEnd : null,
      routineId: stays ? draft.routineId : null,
      seriesId: stays ? draft.seriesId : null,
    }, repeat, scope)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!draft.title.trim()) return
    // Another frequency is always about the next ones.
    if (series && JSON.stringify(repeat) === JSON.stringify(repeatOf(series))) setAsking('save')
    else save('next')
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <label>
          What
          <input ref={what} value={draft.title} maxLength={200} required onChange={(e) => edit({ title: e.target.value })} />
        </label>
        <div className="pair">
          <label>
            Day
            <input type="date" required value={draft.date} onChange={(e) => changeDate(e.target.value)} />
          </label>
          {!birthday && (
            <label>
              Time
              <input type="time" value={draft.time ?? ''} onChange={(e) => edit({ time: e.target.value || null })} />
            </label>
          )}
        </div>
        {!birthday && (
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
        )}
        {!birthday && draft.time && <RemindField value={draft.remindMin} onChange={(remindMin) => edit({ remindMin })} />}
        <LifePicker value={draft.life} onChange={(life) => edit({ life })} />
        {task.routineId ? (
          <p className="soft">This comes from your routines. Here you change only this day; its usual days are in Me.</p>
        ) : (
          <>
            {!birthday && <RepeatFields date={draft.date} value={repeat} onChange={setRepeat} />}
            <label className="check">
              <input type="checkbox" checked={birthday} onChange={(e) => changeBirthday(e.target.checked)} />
              It’s a birthday
            </label>
          </>
        )}
        {!birthday && (
          <label className="check">
            <input
              type="checkbox"
              checked={draft.kind === 'fixed'}
              onChange={(e) => edit({ kind: e.target.checked ? 'fixed' : 'flexible' })}
            />
            Never move or skip it
          </label>
        )}
        {asking ? (
          <div className="stack tight" role="group" aria-label={asking === 'save' ? 'What should change?' : 'What should go away?'}>
            <p>{asking === 'save' ? 'It repeats. What should change?' : 'It repeats. What should go away?'}</p>
            <button type="button" className="primary" autoFocus onClick={() => (asking === 'save' ? save('one') : onDelete('one'))}>
              Only this one
            </button>
            <button type="button" className="secondary" onClick={() => (asking === 'save' ? save('next') : onDelete('next'))}>
              This and the next ones
            </button>
            <button type="button" className="quiet" onClick={() => setAsking(null)}>
              Go back
            </button>
          </div>
        ) : (
          <>
            <button className="primary">{isNew ? 'Add task' : 'Save changes'}</button>
            {!isNew && (
              <button type="button" className="quiet" onClick={() => (series ? setAsking('delete') : onDelete('one'))}>
                Delete task
              </button>
            )}
          </>
        )}
      </form>
    </Sheet>
  )
}
