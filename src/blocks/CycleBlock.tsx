import { useState } from 'react'
import { Moon } from '../components/Moon'
import { cycleDay, moonOf, type Cycle, type Energy } from '../core/blocks'
import { addDays } from '../core/date'
import { dayAndMonth } from '../core/words'
import { eraseCycle, readCycle, writeCycle } from '../data/cycle'
import { Block } from './Block'

const PARTS = [
  { name: 'period', tone: 'rose', line: 'A good time to go lighter and ask less of the day.' },
  { name: 'rising', tone: 'mint', line: 'Energy often picks up around now. Nice for starting things.' },
  { name: 'bright days', tone: 'gold', line: 'Many people feel at their most lively.' },
  { name: 'winding down', tone: 'lilac', line: 'Finishing often feels better than starting. Leave room for rest.' },
] as const

function partOf(day: number, { length, period }: Cycle) {
  if (day <= period) return PARTS[0]
  if (day < length - 16) return PARTS[1]
  return day <= length - 12 ? PARTS[2] : PARTS[3]
}
const ENERGY: Energy[] = ['Low', 'Okay', 'Good']

interface Props {
  date: string
  /** It is already a minimum day. */
  minimum: boolean
  /** Only today can be made lighter. */
  onLighter?(): void
}

export function CycleBlock({ date, minimum, onLighter }: Props) {
  const [cycle, setCycle] = useState<Cycle | null>(() => readCycle())
  const [editing, setEditing] = useState(false)
  const save = (next: Cycle) => {
    setCycle(next)
    writeCycle(next)
  }
  const day = cycle && cycleDay(cycle.start, cycle.length, date)
  const now = cycle && day ? { day, moon: moonOf(day, cycle), part: partOf(day, cycle) } : null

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
        <>
          <div className="cycle-now">
            <div>
              <Moon {...now.moon} />
              <div className="cycle-days" aria-hidden="true">
                {Array.from({ length: Math.ceil(cycle.length / 2) }, (_, i) => (
                  <i key={i} className={partOf(i * 2 + 1, cycle).tone} data-now={Math.ceil(now.day / 2) === i + 1} />
                ))}
              </div>
            </div>
            <div>
              <p className="moon-name">{now.moon.name}</p>
              <p className={`cycle-day ${now.part.tone}`}>{`Day ${now.day}, ${now.part.name}`}</p>
              <p className="soft">{now.part.line}</p>
              <p className="soft">{`Next one around ${dayAndMonth(addDays(date, cycle.length - now.day + 1))}`}</p>
            </div>
          </div>
          <div className="row" role="group" aria-label="How are you today?">
            <span className="soft">How are you today?</span>
            {ENERGY.map((e) => (
              <button
                key={e}
                type="button"
                className="chip"
                aria-pressed={cycle.energy?.[date] === e}
                onClick={() => {
                  const { [date]: said, ...others } = cycle.energy ?? {}
                  save({ ...cycle, energy: said === e ? others : { ...others, [date]: e } })
                }}
              >
                {e}
              </button>
            ))}
          </div>
          {onLighter && !minimum && (now.day <= cycle.period || cycle.energy?.[date] === 'Low') && (
            <div className="lighter">
              <p className="soft">Three small things can be enough today.</p>
              <button type="button" className="secondary small" onClick={onLighter}>Make today lighter</button>
            </div>
          )}
        </>
      )}
      {cycle && !now && !editing && <p className="soft">This day is before the last start you wrote down.</p>}
      {(!cycle || editing) && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            const number = (name: string, low: number, high: number, or: number) => Math.min(high, Math.max(low, Math.round(Number(form.get(name))) || or))
            save({ ...cycle, start: String(form.get('start')) || date, length: number('length', 15, 60, 28), period: number('period', 1, 14, 5) })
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
                eraseCycle()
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
        <button type="button" className="link" onClick={() => save({ ...cycle, start: date })}>
          My period started today
        </button>
      )}
      <small className="soft">
        {cycle && !editing && 'The moon follows your cycle, not the sky. '}
        An estimate, not medical advice or birth control. It stays on this device{cycle ? '. Deleting the app from your phone erases it too.' : '.'}
      </small>
    </Block>
  )
}
