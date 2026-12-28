import { useState, type FormEvent } from 'react'
import { art, hasArt } from '../art'
import { pick } from '../core/blocks'
import { LONGEST_BOOK, SHELVES, type Book, type ShelfName } from '../core/types'
import { count } from '../core/words'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

export const SHELF_NAMES: Record<ShelfName, string> = { reading: 'Reading now', want: 'Want to read', finished: 'Finished' }
const TINTS = 8
/** A colour for each book: always the same one, but never next to its equal on a shelf. */
export function tintsOf(books: Book[]): Map<string, number> {
  const tints = new Map<string, number>()
  for (const shelf of SHELVES) {
    const last: number[] = []
    for (const book of books.filter((b) => b.shelf === shelf)) {
      let tint = pick(book.title, TINTS)
      while (last.slice(-2).includes(tint)) tint = (tint + 3) % TINTS
      last.push(tint)
      tints.set(book.id, tint)
    }
  }
  return tints
}
/** Thick books are wider. The height only makes the row look like a real one. */
const sizeOf = (book: Book) => ({ width: Math.round((book.author ? 42 : 36) + Math.min(14, (book.pages ?? 250) / 50)), height: 146 + pick(`${book.title}${book.id}`, 6) * 8 })

export const newBook = (): Book => ({ id: crypto.randomUUID(), title: '', author: '', pages: null, page: 0, shelf: 'reading', finishedOn: null })
export const pageOf = (book: Book) => (book.pages ? `Page ${book.page} of ${book.pages}` : `Page ${book.page}`)

interface Props {
  books: Book[]
  today: string
  /** Opens on this book instead of the whole shelf. */
  first?: Book
  /** The page comes apart: moving forward counts for the day. */
  onSave(book: Book, page: number): void
  onRemove(book: Book): void
  onClose(): void
}

export function Shelf({ books, today, first, onSave, onRemove, onClose }: Props) {
  const [editing, setEditing] = useState<Book | null>(first ?? null)
  const isNew = editing !== null && !books.some((b) => b.id === editing.id)
  const tints = tintsOf(books)
  const back = () => (first ? onClose() : setEditing(null))

  return (
    <Sheet title={!editing ? 'My shelf' : isNew ? 'New book' : 'Edit book'} onClose={onClose}>
      {editing ? (
        <BookForm
          key={editing.id}
          book={editing}
          isNew={isNew}
          today={today}
          onSave={(book, page) => {
            onSave(book, page)
            back()
          }}
          onRemove={() => {
            onRemove(editing)
            back()
          }}
          onBack={first ? undefined : back}
        />
      ) : (
        <>
          {!books.length && (
            <div className="empty">
              {hasArt('lumi-books') && <img src={art('lumi-books')} alt="" />}
              <p>Your shelf is waiting for its first book.</p>
            </div>
          )}
          {SHELVES.map((shelf) => {
            const here = books.filter((b) => b.shelf === shelf)
            return here.length > 0 && (
              <section key={shelf} className="shelf" aria-label={SHELF_NAMES[shelf]}>
                <h3>{SHELF_NAMES[shelf]} <small>{count(here.length, 'book')}</small></h3>
                <ul>
                  {here.map((b) => (
                    <li key={b.id}>
                      <button type="button" className="spine" data-tint={tints.get(b.id)} style={sizeOf(b)} aria-label={`Open ${b.title}`} onClick={() => setEditing(b)}>
                        <span><b>{b.title}</b>{b.author && <i>{b.author}</i>}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          {books.length ? (
            <button type="button" className="round big rose add-book" aria-label="Add a book" onClick={() => setEditing(newBook())}>
              <Icon name="Plus" />
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => setEditing(newBook())}>
              <Icon name="Plus" /> Add a book
            </button>
          )}
        </>
      )}
    </Sheet>
  )
}

const whole = (text: string) => (text.trim() ? Math.max(0, Math.round(Number(text)) || 0) : null)

function BookForm({ book, isNew, today, onSave, onRemove, onBack }: { book: Book; isNew: boolean; today: string; onSave(book: Book, page: number): void; onRemove(): void; onBack?(): void }) {
  const [draft, setDraft] = useState(book)
  const [removing, setRemoving] = useState(false)
  const [pages, setPages] = useState(book.pages ? String(book.pages) : '')
  const [page, setPage] = useState(String(book.page))
  const edit = (change: Partial<Book>) => setDraft({ ...draft, ...change })
  function submit(event: FormEvent) {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) return
    const total = whole(pages) || null
    const finishedOn = draft.shelf === 'finished' ? (draft.finishedOn ?? today) : null
    onSave({ ...draft, title, author: draft.author.trim(), pages: total, finishedOn }, Math.min(whole(page) ?? 0, total ?? LONGEST_BOOK))
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label>
        Title
        <input required maxLength={200} value={draft.title} onChange={(e) => edit({ title: e.target.value })} />
      </label>
      <label>
        Author
        <input maxLength={200} value={draft.author} onChange={(e) => edit({ author: e.target.value })} />
      </label>
      <fieldset>
        <legend>Where it is</legend>
        <div className="row">
          {SHELVES.map((shelf) => (
            <label key={shelf} className="chip">
              <input type="radio" name="shelf" checked={draft.shelf === shelf} onChange={() => edit({ shelf })} />
              {SHELF_NAMES[shelf]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="pair">
        <label>
          Pages in all
          <input type="number" inputMode="numeric" min={1} max={LONGEST_BOOK} value={pages} onChange={(e) => setPages(e.target.value)} />
        </label>
        {draft.shelf === 'reading' && (
          <label>
            Page I’m on
            <input type="number" inputMode="numeric" min={0} max={LONGEST_BOOK} value={page} onChange={(e) => setPage(e.target.value)} />
          </label>
        )}
      </div>
      {!isNew && book.shelf === 'reading' && draft.shelf === 'reading' && <p className="soft">Pages you move forward here count for today.</p>}
      <button className="primary">{isNew ? 'Add book' : 'Save book'}</button>
      <div className="row between">
        {onBack ? <button type="button" className="quiet" onClick={onBack}>Back to the shelf</button> : <span />}
        {!isNew && <button type="button" className="quiet" onClick={() => setRemoving(true)}>Remove book</button>}
      </div>
      {removing && (
        <div className="notice stack tight" role="alert">
          <p>Take this book off the shelf? The pages you read stay in their days.</p>
          <div className="row">
            <button type="button" className="secondary small" onClick={onRemove}>Remove it</button>
            <button type="button" className="quiet" onClick={() => setRemoving(false)}>Keep it</button>
          </div>
        </div>
      )}
    </form>
  )
}
