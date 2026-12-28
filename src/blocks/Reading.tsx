import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Icon } from '../components/Icon'
import { Shelf, pageOf, tintsOf } from '../components/Shelf'
import type { Book } from '../core/types'
import { Block } from './Block'
import { Bars } from './LastDays'

const MOST = 5000

interface Props {
  pages: number
  goal: number
  days: { date: string; amount: number }[]
  books: Book[]
  today: string
  onChange(pages: number): void
  onGoal(goal: number): void
  onBook(book: Book, page: number): void
  onRemoveBook(book: Book): void
  onFinish(book: Book): void
}

export function Reading({ pages, goal, days, books, today, onChange, onGoal, onBook, onRemoveBook, onFinish }: Props) {
  /** The shelf, or one book of it. */
  const [shelf, setShelf] = useState<{ first?: Book } | null>(null)
  const tints = tintsOf(books)
  const open = books.filter((b) => b.shelf === 'reading')
  const [draft, setDraft] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const held = useRef<{ value: number; timer?: ReturnType<typeof setTimeout> } | null>(null)
  const shown = draft ?? pages

  useEffect(() => () => clearTimeout(held.current?.timer), [])

  /** Counts while the button is held, faster and faster, and saves once at the end. */
  function press(by: number) {
    const hold = { value: pages } as { value: number; timer?: ReturnType<typeof setTimeout> }
    held.current = hold
    let wait = 420
    const step = () => {
      hold.value = Math.min(MOST, Math.max(0, hold.value + by))
      setDraft(hold.value)
      hold.timer = setTimeout(step, wait)
      wait = Math.max(45, wait * 0.8)
    }
    step()
  }
  function release() {
    if (!held.current) return
    clearTimeout(held.current.timer)
    if (held.current.value !== pages) onChange(held.current.value)
    held.current = null
    setDraft(null)
  }
  const button = (by: number, label: string) => ({
    'aria-label': label,
    onPointerDown: () => press(by),
    onPointerUp: release,
    onPointerLeave: release,
    onPointerCancel: release,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    // The keyboard and screen readers click without a pointer.
    onClick: (e: MouseEvent) => e.detail === 0 && onChange(Math.min(MOST, Math.max(0, pages + by))),
  })

  return (
    <Block id="reading" side={<button type="button" className="link" onClick={() => setShelf({})}>{books.length ? 'My shelf' : 'Start a shelf'}</button>}>
      <div className="pages">
        <button type="button" className="round big" disabled={!shown} {...button(-1, 'One page less')}>
          <Icon name="Minus" />
        </button>
        <p>
          <span className="dots">{shown}</span>
          <small>{shown === 1 ? 'page today' : 'pages today'}</small>
        </p>
        <button type="button" className="round big pearl" {...button(1, 'One more page')}>
          <Icon name="Plus" />
        </button>
      </div>
      <progress value={Math.min(shown, goal)} max={goal} aria-label="Pages read" />
      {open.length > 0 && (
        <ul className="open-books" aria-label="Reading now">
          {open.map((b) => (
            <li key={b.id}>
              <button type="button" className="open-book" aria-label={`Open ${b.title}`} onClick={() => setShelf({ first: b })}>
                <i className="mini-spine" data-tint={tints.get(b.id)} />
                <span><b>{b.title}</b><small>{pageOf(b)}</small></span>
              </button>
              {b.pages !== null && b.page >= b.pages && <button type="button" className="secondary small" onClick={() => onFinish(b)}>Finished it?</button>}
            </li>
          ))}
        </ul>
      )}
      <Bars label="Pages in the last seven days" unit="page" many="pages" goal={goal} days={days} />
      <div className="row between">
        <button type="button" className="link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {`Goal: ${goal} pages`}
        </button>
        <small className="soft">Hold + to speed up</small>
      </div>
      {editing && (
        <label>
          Pages a day
          <input type="number" inputMode="numeric" min={1} max={1000} defaultValue={goal} onBlur={(e) => Number(e.target.value) >= 1 && onGoal(Math.min(1000, Number(e.target.value)))} />
        </label>
      )}
      {shelf && <Shelf books={books} today={today} first={shelf.first} onSave={onBook} onRemove={onRemoveBook} onClose={() => setShelf(null)} />}
    </Block>
  )
}
