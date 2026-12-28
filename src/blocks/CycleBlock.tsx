import { useState } from 'react'
import { cycleDay, type Cycle } from '../core/blocks'
import { addDays } from '../core/date'
import { dayAndMonth } from '../core/words'
import { readLocal, removeLocal, writeLocal } from '../data/storage'
import { Block } from './Block'

/** Kept only on this device, one for each person who signs in here. It never goes to the database or the AI. */
const key = () => `cycle:${readLocal<string>('last-user') ?? ''}`

function phase(day: number, { length, period }: Cycle) {
  if (day <= period) return { name: 'Period', line: 'A good day to go lighter.' }
  if (day < length - 16) return { name: 'Rising', line: 'Energy often picks up around now.' }
  if (day <= length - 12) return { name: 'Bright days', line: 'Many people feel at their most lively.' }
  return { name: 'Winding down', line: 'Leave some room for rest.' }
}

export function CycleBlock({ date }: { date: string }) {
  const [cycle, setCycle] = useState<Cycle | null>(() => readLocal<Cycle>(key()))
  const [editing, setEditing] = useState(false)
  const save = (next: Cycle) => {
    setCycle(next)
    writeLocal(key(), next)
  }
  const day = cycle && cycleDay(cycle.start, cycle.length, date)
  const now = cycle && day && phase(day, cycle)

  return (
    <Block
      id="cycle"
      side={
        cycle && (
          <button type="button" className="link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            {editing ? 'Close' : 'Edit'}
          </button>
        )
      }
    >
      {cycle && now && !editing && (
        <div className="moon-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              {(['rose', 'lilac'] as const).map((tone) => (
                <radialGradient key={tone} id={`cycle-${tone}`} className={tone}>
                  <stop className="core" offset="0.1" />
                  <stop className="body" offset="0.62" />
                  <stop className="rim" offset="1" />
                </radialGradient>
              ))}
            </defs>
            {Array.from({ length: cycle.length }, (_, i) => {
              const turn = (i / cycle.length) * 2 * Math.PI
              const [x, y] = [60 + 52 * Math.sin(turn), 60 - 52 * Math.cos(turn)]
              const tone = i < cycle.period ? 'rose' : 'lilac'
              return i + 1 === day ? (
                <g key={i} className={tone} data-on="true">
                  <circle cx={x} cy={y} r="6.500" fill={`url(#cycle-${tone})`} />
                </g>
              ) : (
                <circle key={i} className={`${tone} small-bead`} data-past={i + 1 < day!} cx={x} cy={y} r="2.800" />
              )
            })}
          </svg>
          <p>
            <small>Day</small>
            <span className="dots">{day}</span>
          </p>
          <div>
            <h3>{now.name}</h3>
            <p className="soft">{now.line}</p>
            <p className="soft">{`Next one around ${dayAndMonth(addDays(date, cycle.length - day! + 1))}`}</p>
          </div>
        </div>
      )}
      {cycle && !now && !editing && <p className="soft">This day is before the last start you wrote down.</p>}
      {(!cycle || editing) && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const number = (name: string, low: number, high: number, or: number) => Math.min(high, Math.max(low, Math.round(Number(form.get(name))) || or))
            save({ start: String(form.get('start')) || date, length: number('length', 15, 60, 28), period: number('period', 1, 14, 5) })
            setEditing(false)
          }}
        >
          <label>
            Last period started on
            <input type="date" name="start" required max={date} defaultValue={cycle?.start ?? date} />
          </label>
          <div className="pair">
            <label>
              Days in a cycle
              <input type="number" name="length" min={15} max={60} defaultValue={cycle?.length ?? 28} />
            </label>
            <label>
              Days of period
              <input type="number" name="period" min={1} max={14} defaultValue={cycle?.period ?? 5} />
            </label>
          </div>
          <button className="primary small">Save</button>
          {cycle && (
            <button
              type="button"
              className="quiet"
              onClick={() => {
                removeLocal(key())
                setCycle(null)
                setEditing(false)
              }}
            >
              Erase from this device
            </button>
          )}
        </form>
      )}
      {cycle && !editing && day !== 1 && (
        <button type="button" className="secondary small" onClick={() => save({ ...cycle, start: date })}>
          Period started today
        </button>
      )}
      <small className="soft">An estimate, not medical advice or birth control. It stays on this device.</small>
    </Block>
  )
}
