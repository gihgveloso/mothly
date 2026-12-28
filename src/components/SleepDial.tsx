import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AddButton, Badge, Block, Checklist } from '../blocks/Block'
import { level, sleptBetween } from '../core/blocks'
import type { Task } from '../core/types'
import { duration } from '../core/words'

const FULL = 12 * 60
const STEP = 15
const START = 7 * 60
const R = 82
const ARC = `M${100 - R} 100A${R} ${R} 0 0 1 ${100 + R} 100`

/** Where each stretch of the arc ends, in minutes. Neutral words: a short night is not a fault. */
const ZONES = [
  { name: 'Short', from: 0, to: 6 * 60 },
  { name: 'Almost', from: 6 * 60, to: 7 * 60 },
  { name: 'Good', from: 7 * 60, to: 9 * 60 },
  { name: 'Long', from: 9 * 60, to: FULL },
]
const TICKS = Array.from({ length: 49 }, (_, i) => (i * FULL) / 48)

/** A point on the arc: minutes slept, and how far from the centre. */
function spot(minutes: number, radius: number): [number, number] {
  const a = (1 - minutes / FULL) * Math.PI
  return [100 + radius * Math.cos(a), 100 - radius * Math.sin(a)]
}

interface Props {
  minutes: number | null
  onChange(minutes: number): void
  onClear(): void
  /** Nights logged lately, in minutes. */
  nights: number[]
  tasks: Task[]
  onToggle(task: Task): void
  onAdd(): void
}

/** The night as an arc from 0 to 12 hours. Drag the moon along it, or use the arrow keys. */
export function SleepDial({ minutes, onChange, onClear, nights, tasks, onToggle, onAdd }: Props) {
  const [exact, setExact] = useState(false)
  const [hours, setHours] = useState({ bed: '23:00', up: '07:00' })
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
    const x = ((event.clientX - box.left) / box.width) * 216 - 108
    const y = 110 - ((event.clientY - box.top) / box.height) * 122
    // Below the horizon, stay at the nearer end of the arc.
    const share = y <= 0 ? (x < 0 ? 0 : 1) : 1 - Math.atan2(y, x) / Math.PI
    preview(Math.round((share * FULL) / STEP) * STEP)
  }

  const shown = Math.min(value ?? 0, FULL)
  const zone = ZONES.find((z) => shown < z.to) ?? ZONES[3]
  const [a, b] = [spot(zone.from, 92), spot(zone.to, 92)]
  return (
    <Block id="sleep" side={<AddButton label="Choose evening habits" onClick={onAdd} />}>
      <div className="row">
        {level(nights, 7 * 60) && <Badge>{level(nights, 7 * 60)}</Badge>}
        <span className="soft">Goal: 7 to 9 hours</span>
      </div>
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
        <svg viewBox="-8 -10 216 122" data-dragging={draft !== null}>
          <defs>
            <radialGradient id="fan" gradientUnits="userSpaceOnUse" cx="100" cy="100" r="92">
              <stop offset="0.1" stopColor="#a58bff" stopOpacity="0" />
              <stop offset="1" stopColor="#a58bff" stopOpacity="0.6" />
            </radialGradient>
          </defs>
          {value !== null && <path className="fan" d={`M100 100L${a}A92 92 0 0 1 ${b}z`} />}
          {TICKS.map((t) => {
            const [x1, y1] = spot(t, 76)
            const [x2, y2] = spot(t, 90)
            const on = value !== null && t >= zone.from && t <= zone.to
            return <line key={t} data-on={on} x1={x1} y1={y1} x2={x2} y2={y2} />
          })}
          {ZONES.map((z) => {
            const mid = (z.from + z.to) / 2
            const [x, y] = spot(mid, 100)
            return (
              <text key={z.name} data-on={value !== null && z === zone} transform={`translate(${x} ${y}) rotate(${(mid / FULL) * 180 - 90})`}>
                {z.name}
              </text>
            )
          })}
          <g className="moon" transform={`translate(${spot(shown, 83)})`}>
            <circle r="10" />
            <path d="M2.500 -5.500A6 6 0 1 0 5.500 2.500 4.700 4.700 0 0 1 2.500 -5.500z" />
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
          <small>h</small>
        </span>
      </div>
      <div className="row between">
        <p className="soft">{value === null ? 'Drag to log last night' : 'Last night'}</p>
        <div className="row">
          {minutes !== null && (
            <button type="button" className="link" aria-label="Clear sleep" onClick={onClear}>
              Clear
            </button>
          )}
          <button type="button" className="link" aria-expanded={exact} onClick={() => setExact(!exact)}>
            Exact times
          </button>
        </div>
      </div>
      {exact && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            onChange(sleptBetween(hours.bed, hours.up))
            setExact(false)
          }}
        >
          <div className="pair">
            <label>
              Fell asleep
              <input type="time" required value={hours.bed} onChange={(e) => setHours({ ...hours, bed: e.target.value })} />
            </label>
            <label>
              Woke up
              <input type="time" required value={hours.up} onChange={(e) => setHours({ ...hours, up: e.target.value })} />
            </label>
          </div>
          <button className="secondary small">Log the night</button>
        </form>
      )}
      <Checklist tasks={tasks} onToggle={onToggle} />
    </Block>
  )
}
