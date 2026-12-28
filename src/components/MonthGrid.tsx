import { parseDate } from '../core/date'
import type { Item } from '../core/series'
import { count, dayAndMonth, weekday } from '../core/words'

interface Props {
  days: { date: string; items: Item[]; cycle: boolean }[]
  today: string
  picked: string
  onPick(date: string): void
}

const MOST_DOTS = 4

export function MonthGrid({ days, today, picked, onPick }: Props) {
  return (
    <div className="card month-grid" role="group" aria-label="Days of the month">
      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <small key={i} aria-hidden="true">{d}</small>)}
      {days.map(({ date, items, cycle }) => {
        // Routines are there every day, so they would only fill the month with dots.
        const special = items.filter((i) => !i.task.routineId)
        return (
          <button
            key={date}
            type="button"
            aria-pressed={date === picked}
            aria-current={date === today ? 'date' : undefined}
            aria-label={`${weekday(date)}, ${dayAndMonth(date)}${special.length ? `, ${count(special.length, 'thing')}` : ''}`}
            data-other={date.slice(0, 7) !== picked.slice(0, 7)}
            data-cycle={cycle}
            onClick={() => onPick(date)}
          >
            {parseDate(date).getDate()}
            <span>{special.slice(0, MOST_DOTS).map((i) => <i key={i.task.id} className="life-dot" data-life={i.task.life ?? undefined} />)}</span>
          </button>
        )
      })}
    </div>
  )
}
