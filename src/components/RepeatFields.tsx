import { useId } from 'react'
import { weekdayOf, type Repeat } from '../core/series'
import { DayPicker } from './DayPicker'

const EVERY = [[null, 'Never'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']] as const

export function RepeatFields({ date, value, onChange }: { date: string; value: Repeat | null; onChange(repeat: Repeat | null): void }) {
  const name = useId()
  return (
    <fieldset className="stack tight">
      <legend>Repeats</legend>
      <div className="choices four">
        {EVERY.map(([every, label]) => (
          <label key={label} className="chip">
            <input
              type="radio"
              name={name}
              checked={(value?.every ?? null) === every}
              onChange={() => onChange(every && { every, weekdays: every === 'week' ? [weekdayOf(date)] : [], endsOn: value?.endsOn ?? null, birthday: false })}
            />
            {label}
          </label>
        ))}
      </div>
      {value?.every === 'week' && <DayPicker value={value.weekdays} onChange={(weekdays) => onChange({ ...value, weekdays })} />}
      {value && !value.birthday && (
        <label>
          Until
          <input type="date" min={date} value={value.endsOn ?? ''} onChange={(e) => onChange({ ...value, endsOn: e.target.value || null })} />
        </label>
      )}
    </fieldset>
  )
}
