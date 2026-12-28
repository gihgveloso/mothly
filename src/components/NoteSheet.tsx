import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ListItem } from '../core/types'
import { useDictation } from '../voice/useDictation'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const LONGEST = 300

export const newNote = (list: string): ListItem => ({ id: crypto.randomUUID(), list, title: '', done: false, details: '', updatedAt: '' })

interface Props {
  note: ListItem
  isNew: boolean
  folders: string[]
  onSave(note: ListItem): void
  onDelete(): void
  onClose(): void
}

export function NoteSheet({ note, isNew, folders, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState(note)
  /** The name of a folder being made, or null. */
  const [naming, setNaming] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const edit = (change: Partial<ListItem>) => {
    setAsking(false)
    setDraft((d) => ({ ...d, ...change }))
  }
  const { mic, speak, problem } = useDictation((words) => {
    const whole = draft.title.trim() ? `${draft.title.trim()} ${words}` : words
    // Something long is a note to read later, not a title.
    if (whole.length <= LONGEST) edit({ title: whole })
    else edit({ title: `${whole.slice(0, 80).trim()}…`, details: [draft.details, whole].filter(Boolean).join('\n').slice(0, 5000) })
  })

  useEffect(() => {
    if (isNew) box.current?.focus()
  }, [isNew])

  const changed = draft.title !== note.title || draft.details !== note.details || (!isNew && draft.list !== note.list)

  function save() {
    const words = draft.title.trim()
    const details = draft.details.trim()
    // Only the details were written: their first line names the note.
    const title = words || details.split('\n')[0].slice(0, LONGEST)
    if (!title) return box.current?.focus()
    const name = naming?.trim()
    const list = name ? (folders.find((f) => f.toLowerCase() === name.toLowerCase()) ?? name) : draft.list
    onSave({ ...draft, title, details, list })
  }

  return (
    <Sheet
      title={isNew ? 'New note' : 'Edit note'}
      onClose={onClose}
      mayClose={() => {
        if (!changed || asking) return true
        setAsking(true)
        return false
      }}
    >
      {asking && (
        <div className="notice stack tight" role="alert">
          <p>{isNew ? 'This note isn’t saved yet.' : 'What you changed isn’t saved yet.'}</p>
          <div className="row">
            <button type="button" className="primary small" onClick={save}>Save it</button>
            <button type="button" className="quiet" onClick={onClose}>Leave without saving</button>
          </div>
        </div>
      )}
      <form
        className="stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="pill-field">
          <input ref={box} aria-label="Note" placeholder={mic === 'reading' ? 'Reading…' : mic === 'on' ? 'Listening' : 'What’s on your mind?'} maxLength={LONGEST} value={draft.title} onChange={(e) => edit({ title: e.target.value })} />
          <button type="button" className="round tiny" aria-label={mic === 'on' ? 'Stop listening' : 'Speak the note'} aria-pressed={mic === 'on'} disabled={mic === 'reading'} onClick={speak}>
            <Icon name="Speak" />
          </button>
        </div>
        {problem && <p role="alert" className="notice">{problem}</p>}
        <label>
          Details
          <textarea rows={5} maxLength={5000} value={draft.details} onChange={(e) => edit({ details: e.target.value })} />
        </label>
        <fieldset>
          <legend>Folder</legend>
          <div className="row folder-choice">
            {[...new Set([...folders, draft.list])].map((name) => (
              <label key={name} className="chip">
                <input type="radio" name="folder" checked={naming === null && draft.list === name} onChange={() => {
                  setNaming(null)
                  edit({ list: name })
                }} />
                {name}
              </label>
            ))}
            <button type="button" className="chip" aria-expanded={naming !== null} onClick={() => setNaming(naming === null ? '' : null)}>
              <Icon name="Plus" /> New folder
            </button>
          </div>
        </fieldset>
        {naming !== null && (
          <label>
            Name of the folder
            <input autoFocus maxLength={40} value={naming} onChange={(e) => setNaming(e.target.value)} />
          </label>
        )}
        <button className="primary">{isNew ? 'Save note' : 'Save changes'}</button>
        {!isNew && <button type="button" className="quiet" onClick={onDelete}>Delete note</button>}
      </form>
    </Sheet>
  )
}
