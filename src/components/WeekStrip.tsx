import { weekOf } from '../core/blocks'
import { parseDate } from '../core/date'
import { dayAndMonth, weekday } from '../core/words'
import { Icon } from './Icon'

interface Props {
  date: string
  today: string
  /** Days where everything planned is done. */
  complete: string[]
  onPick(date: string): void
}

export function WeekStrip({ date, today, complete, onPick }: Props) {
  return (
    <div className="week" role="group" aria-label="This week">
      {weekOf(date).map((d) => (
        <button
          key={d}
          data-date={d}
          type="button"
          aria-pressed={d === date}
          aria-current={d === today ? 'date' : undefined}
          aria-label={`${weekday(d)}, ${dayAndMonth(d)}${complete.includes(d) ? ', all done' : ''}`}
          onClick={() => onPick(d)}
        >
          <span>{weekday(d)[0]}</span>
          <b>{parseDate(d).getDate()}</b>
          <i>{complete.includes(d) && <Icon name="Check" />}</i>
        </button>
      ))}
    </div>
  )
}
