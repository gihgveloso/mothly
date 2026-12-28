import { useId } from 'react'
import { LIVES, type Life } from '../core/types'

export const LIFE_NAMES: Record<Life, string> = { study: 'Study', work: 'Work', family: 'Family', sport: 'Sport', home: 'Home', me: 'Me' }

export function LifePicker({ value, onChange }: { value: Life | null; onChange(life: Life | null): void }) {
  const name = useId()
  return (
    <fieldset>
      <legend>Part of life</legend>
      <div className="lives">
        {([...LIVES, null] as const).map((life) => (
          <label key={life ?? 'none'} className="chip" data-life={life ?? undefined}>
            <input type="radio" name={name} checked={value === life} onChange={() => onChange(life)} />
            {life && <i className="life-dot" />}
            {life ? LIFE_NAMES[life] : 'None'}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
