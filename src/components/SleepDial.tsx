import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { duration } from '../core/words'

const FULL = 12 * 60
const STEP = 15
const START = 7 * 60
const R = 82
const LENGTH = Math.PI * R
const ARC = `M${100 - R} 100A${R} ${R} 0 0 1 ${100 + R} 100`

interface Props {
  minutes: number | null
  onChange(minutes: number): void
  onClear(): void
}

/** The night as an arc from 0 to 12 hours. Drag the moon along it, or use the arrow keys. */
export function SleepDial({ minutes, onChange, onClear }: Props) {
  const [draft, setDraft] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<number | null>(null)
  const change = useRef(onChange)
  change.current = onChange
  const value = draft ?? minutes

  function settle() {
    clearTimeout(timer.current)
    if (pending.current !== null) change.current(pending.current)
    pending.current = null
    setDraft(null)
  }
  // Leaving the screen mid-adjustment still saves it.
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      if (pending.current !== null) change.current(pending.current)
      pending.current = null
    },
    [],
  )

  function preview(next: number) {
    pending.current = Math.min(FULL, Math.max(0, next))
    setDraft(pending.current)
  }

  function onKeyDown(event: KeyboardEvent) {
    const base = pending.current ?? minutes
    const by = { ArrowUp: STEP, ArrowRight: STEP, ArrowDown: -STEP, ArrowLeft: -STEP, PageUp: 60, PageDown: -60 }[event.key]
    if (event.key === 'Home') preview(0)
    else if (event.key === 'End') preview(FULL)
    else if (by) preview(base === null ? START : base + by)
    else return
    event.preventDefault()
    clearTimeout(timer.current)
    timer.current = setTimeout(settle, 500)
  }

  function follow(event: PointerEvent<SVGElement>) {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * 200 - 100
    const y = 100 - ((event.clientY - box.top) / box.height) * 112
    // Below the horizon, stay at the nearer end of the arc.
    const share = y <= 0 ? (x < 0 ? 0 : 1) : 1 - Math.atan2(y, x) / Math.PI
    preview(Math.round((share * FULL) / STEP) * STEP)
  }

  const shown = Math.min(value ?? 0, FULL)
  const angle = (1 - shown / FULL) * Math.PI
  return (
    <section className="card night" aria-label="Sleep log">
      <h2>Sleep</h2>
      <div
        className="dial"
        role="slider"
        tabIndex={0}
        aria-label="Sleep"
        aria-valuemin={0}
        aria-valuemax={FULL}
        aria-valuenow={shown}
        aria-valuetext={value === null ? 'Not logged' : duration(value)}
        onKeyDown={onKeyDown}
        onBlur={settle}
      >
        <svg viewBox="0 0 200 112" data-dragging={draft !== null}>
          <defs>
            <linearGradient id="night">
              <stop stopColor="#7f8cff" />
              <stop offset="0.6" stopColor="#c9abff" />
              <stop offset="1" stopColor="#ffb3cf" />
            </linearGradient>
          </defs>
          <path className="track" d={ARC} />
          <path className="fill" d={ARC} strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - shown / FULL)} opacity={shown ? 1 : 0} />
          <g className="moon" transform={`translate(${100 + R * Math.cos(angle)} ${100 - R * Math.sin(angle)})`}>
            <circle r="12" />
            <path d="M3 -6.500A7 7 0 1 0 6.500 3 5.500 5.500 0 0 1 3 -6.500z" />
          </g>
          <path
            className="grab"
            d={ARC}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              follow(e)
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
            onPointerUp={settle}
            onPointerCancel={settle}
          />
        </svg>
        <span className="dots" aria-hidden="true">
          {value === null ? '-:--' : `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`}
        </span>
      </div>
      <div className="row between">
        <p className="soft">{value === null ? 'Drag the moon to log last night' : 'hours last night'}</p>
      <button type="button" className="quiet" aria-label="Clear sleep" disabled={minutes === null} onClick={onClear}>
        Clear
      </button>
      </div>
    </section>
  )
}
