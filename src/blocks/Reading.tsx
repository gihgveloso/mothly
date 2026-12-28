import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Icon } from '../components/Icon'
import { Block } from './Block'
import { Bars } from './LastDays'

const MOST = 5000

export function Reading({ pages, goal, days, onChange, onGoal }: { pages: number; goal: number; days: { date: string; amount: number }[]; onChange(pages: number): void; onGoal(goal: number): void }) {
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
    <Block id="reading">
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
    </Block>
  )
}
