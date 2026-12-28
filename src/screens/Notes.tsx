import { useState } from 'react'
import { art } from '../art'
import { Icon } from '../components/Icon'
import { NoteSheet, newNote } from '../components/NoteSheet'
import { Toast, type Notice } from '../components/Toast'
import { LISTS, listNames } from '../core/blocks'
import { addDays, localDate } from '../core/date'
import type { ListItem } from '../core/types'
import { count, dayAndMonth } from '../core/words'
import { useItems } from '../data/useItems'
import { useNow } from '../data/useNow'

/** What is open first, in the order it was written. */
const inOrder = (items: ListItem[]) => [...items].sort((a, b) => Number(a.done) - Number(b.done))

export function Notes() {
  const today = localDate(useNow())
  const { items, ready, failed, reload, add, tick, save, remove, problem } = useItems()
  /** A folder, or null for all of them. */
  const [folder, setFolder] = useState<string | null>(null)
  const [recent, setRecent] = useState(false)
  const [sheet, setSheet] = useState<{ note: ListItem; isNew: boolean } | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)

  const folders = listNames(items)
  const open = (list?: string) => items.filter((i) => !i.done && (!list || i.list === list)).length
  const write = (list = folder ?? LISTS[0]) => setSheet({ note: newNote(list), isNew: true })
  const latest = [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 30)

  function dateOf({ updatedAt }: ListItem): string {
    const day = updatedAt ? localDate(new Date(updatedAt)) : today
    return day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : dayAndMonth(day)
  }
  const rows = (notes: ListItem[], label: string, withFolder = false) => (
    <ul className="checklist notes" aria-label={label}>
      {notes.map((note) => (
        <li key={note.id} data-done={note.done}>
          <input type="checkbox" className="tick" aria-label={note.title} checked={note.done} onChange={() => tick(note)} />
          <button type="button" className="open-note" aria-label={`Open ${note.title}`} onClick={() => setSheet({ note, isNew: false })}>
            <span className="title">{note.title}</span>
            {note.details && <small>{note.details}</small>}
            {withFolder && <small>{`${note.list}, ${dateOf(note)}`}</small>}
          </button>
        </li>
      ))}
    </ul>
  )
  const card = (name: string) => {
    const notes = inOrder(items.filter((i) => i.list === name))
    return (
      <section key={name} className="card folder" aria-label={name}>
        <header className="row between">
          <h2>{name} <small className="soft">{open(name)}</small></h2>
          <button type="button" className="round tiny" aria-label={`Write in ${name}`} onClick={() => write(name)}>
            <Icon name="Plus" />
          </button>
        </header>
        {notes.length ? rows(notes, `Notes in ${name}`) : <p className="soft">{`Nothing in ${name} yet.`}</p>}
      </section>
    )
  }

  return (
    <div className="stack loose notes-page" aria-busy={!ready && !failed}>
      <header className="row between">
        <div>
          <p className="soft">{ready && (open() ? `${count(open(), 'note')} open` : 'All clear')}</p>
          <h1>Notes</h1>
        </div>
        <button type="button" className="primary small" onClick={() => write()}>
          <Icon name="Plus" /> New note
        </button>
      </header>

      <div className="layers" role="group" aria-label="Folders">
        <button type="button" className="chip" aria-pressed={!recent && folder === null} onClick={() => {
          setRecent(false)
          setFolder(null)
        }}>
          All <small>{open()}</small>
        </button>
        <button type="button" className="chip" aria-pressed={recent} onClick={() => setRecent(true)}>Recent</button>
        {folders.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={!recent && folder === name} onClick={() => {
            setRecent(false)
            setFolder(name)
          }}>
            {name} <small>{open(name)}</small>
          </button>
        ))}
      </div>

      {failed && (
        <div className="notice row between">
          <p>{ready ? 'This is what was here a moment ago. The latest version didn’t load.' : 'Your notes didn’t load. They need a connection.'}</p>
          <button type="button" className="quiet" onClick={reload}>Try again</button>
        </div>
      )}

      {ready && !items.length && folder === null && (
        <div className="empty card">
          <img src={art('lumi-notes')} alt="" />
          <p>Shopping, home and stray ideas, each in its own folder. Write the first one, or say it to Lumi in Today.</p>
        </div>
      )}
      {items.length > 0 && recent && <section className="card folder" aria-label="Recent">{rows(latest, 'Recent notes', true)}</section>}
      {!recent && folder !== null && card(folder)}
      {!recent && folder === null && items.length > 0 && <div className="folders">{folders.filter((name) => items.some((i) => i.list === name)).map(card)}</div>}

      <Toast problem={problem} notice={notice} onDismiss={() => setNotice(null)} />

      {sheet && (
        <NoteSheet
          key={sheet.note.id}
          {...sheet}
          folders={folders}
          onClose={() => setSheet(null)}
          onSave={(note) => {
            setSheet(null)
            setNotice(null)
            if (sheet.isNew) void add(note)
            else void save(note, sheet.note, () => setNotice({ text: 'This note changed on another device too, so both versions are here.' }))
            // Its new folder may not be the one on screen.
            if (folder !== null && note.list !== folder) setFolder(note.list)
          }}
          onDelete={() => {
            const { note } = sheet
            setSheet(null)
            void remove(note)
            setNotice({ text: `${note.title} deleted`, undo: () => void add(note) })
          }}
        />
      )}
    </div>
  )
}
