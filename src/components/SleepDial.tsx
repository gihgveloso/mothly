import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { art } from '../art'
import { duration } from '../core/words'

const FULL = 12 * 60
const STEP = 15
const START = 7 * 60
const R = 38
const LENGTH = 2 * Math.PI * R

interface Props {
  minutes: number | null
  onChange(minutes: number): void
  onClear(): void
}

/** A ring where a full turn is 12 hours. Drag along it, or use the arrow keys. */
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
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1
    const next = Math.round((turn * FULL) / STEP) * STEP
    // Near the top, stay on the side the finger came from instead of jumping between 0 and 12 h.
    const from = pending.current ?? next
    preview(Math.abs(next - from) > FULL / 2 ? (from > FULL / 2 ? FULL : 0) : next)
  }

  const shown = Math.min(value ?? 0, FULL)
  const angle = (shown / FULL) * 2 * Math.PI
  return (
    <section className="card gauge" aria-label="Sleep log">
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
        <svg viewBox="0 0 100 100" data-dragging={draft !== null}>
          <circle className="track" cx="50" cy="50" r={R} />
          <circle
            className="fill"
            cx="50"
            cy="50"
            r={R}
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - shown / FULL)}
            opacity={shown ? 1 : 0}
          />
          <circle className="knob" cx={50 + R * Math.sin(angle)} cy={50 - R * Math.cos(angle)} r="6.500" />
          <circle
            className="grab"
            cx="50"
            cy="50"
            r={R}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              follow(e)
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
            onPointerUp={settle}
            onPointerCancel={settle}
          />
        </svg>
        <img src={art('sono')} alt="" draggable={false} />
      </div>
      <p>
        {value === null ? 'Drag the ring' : <><span className="dots">{`${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`}</span> last night</>}
      </p>
      <button type="button" className="quiet" disabled={minutes === null} onClick={onClear}>
        Clear sleep
      </button>
    </section>
  )
}
