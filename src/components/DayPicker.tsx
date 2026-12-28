import { daysInWords } from '../core/series'
import { ALL_DAYS } from '../core/types'

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PRESETS = [ALL_DAYS, [1, 2, 3, 4, 5], [6, 7]]

/** Days of the week, one by one or in the usual groups. There is always at least one. */
export function DayPicker({ value, onChange }: { value: number[]; onChange(days: number[]): void }) {
  const toggle = (d: number) => {
    const next = value.includes(d) ? value.filter((x) => x !== d) : [...value, d].sort()
    if (next.length) onChange(next)
  }
  return (
    <div className="stack tight">
      <div className="day-presets">
        {PRESETS.map((days) => (
          <button key={days.length} type="button" className="chip" aria-pressed={value.join() === days.join()} onClick={() => onChange(days)}>
            {daysInWords(days)}
          </button>
        ))}
      </div>
      <div className="day-row">
        {NAMES.map((name, i) => (
          <label key={name} className="chip">
            <input type="checkbox" aria-label={name} checked={value.includes(i + 1)} onChange={() => toggle(i + 1)} />
            {name[0]}
          </label>
        ))}
      </div>
    </div>
  )
}
