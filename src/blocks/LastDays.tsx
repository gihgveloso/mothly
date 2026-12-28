import type { ReactNode } from 'react'
import { count, weekday } from '../core/words'

/** A small strip with one mark for each day. */
export function DayStrip({ label, days, now = days.at(-1)?.date }: { label: string; now?: string; days: { date: string; mark: ReactNode; said: string }[] }) {
  return (
    <ul className="strip" aria-label={label}>
      {days.map(({ date, mark, said }) => (
        <li key={date} data-now={date === now} aria-label={`${weekday(date)}, ${said}`}>
          {mark}
          <small aria-hidden="true">{weekday(date)[0]}</small>
        </li>
      ))}
    </ul>
  )
}

/** Seven bars against the goal. */
export function Bars({ label, unit, many, goal, days }: { label: string; unit: string; many: string; goal: number; days: { date: string; amount: number }[] }) {
  return (
    <DayStrip
      label={label}
      days={days.map(({ date, amount }) => ({
        date,
        said: count(amount, unit, many),
        mark: (
          <i className="bar">
            <i style={{ height: `${Math.min(100, (amount / goal) * 100)}%` }} />
          </i>
        ),
      }))}
    />
  )
}
