import { remindersOn } from '../data/reminding'

const CHOICES = [0, 5, 10, 15, 30, 60]

export const remindInWords = (min: number) => (min === 0 ? 'At the time' : min === 60 ? '1 hour before' : `${min} minutes before`)

/** Whether something with a time reminds, and how long before. */
export function RemindField({ value, onChange }: { value: number | null | undefined; onChange(value: number | null): void }) {
  return (
    <div className="stack tight">
      <label>
        Remind me
        <select value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">No reminder</option>
          {[...new Set([...CHOICES, ...(value ? [value] : [])])].sort((a, b) => a - b).map((min) => (
            <option key={min} value={min}>{remindInWords(min)}</option>
          ))}
        </select>
      </label>
      {typeof value === 'number' && !remindersOn() && <small className="soft">Reminders are off on this device. Turn them on in Me.</small>}
    </div>
  )
}
