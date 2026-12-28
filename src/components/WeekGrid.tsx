import type { CSSProperties, MouseEvent } from 'react'
import { parseDate, toTime } from '../core/date'
import { placed, type Item } from '../core/series'
import { dayAndMonth, weekday } from '../core/words'
import { Icon } from './Icon'

interface Props {
  days: { date: string; items: Item[]; cycle: boolean }[]
  today: string
  onOpen(item: Item): void
  onAdd(date: string, time: string): void
}

/** The week with its hours. A click on an empty place starts something new there. */
export function WeekGrid({ days, today, onOpen, onAdd }: Props) {
  const spots = days.map((d) => placed(d.items))
  const all = spots.flat()
  const first = Math.floor(Math.min(7 * 60, ...all.map((p) => p.from)) / 60)
  const last = Math.ceil(Math.max(22 * 60, ...all.map((p) => p.to)) / 60)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const free = days.map((d) => d.items.filter((i) => !i.task.time))

  function addAt(event: MouseEvent<HTMLDivElement>, date: string) {
    if (event.target !== event.currentTarget) return
    const box = event.currentTarget.getBoundingClientRect()
    const minutes = first * 60 + ((event.clientY - box.top) / box.height) * hours.length * 60
    onAdd(date, toTime(Math.min(23 * 60 + 30, Math.floor(minutes / 30) * 30)))
  }

  return (
    <div className="card week-grid" style={{ '--hours': hours.length } as CSSProperties}>
      <div className="week-heads">
        <span />
        {days.map(({ date, cycle }) => (
          <h3 key={date} data-today={date === today} data-cycle={cycle} aria-label={`${weekday(date)}, ${dayAndMonth(date)}`}>
            <span>{weekday(date).slice(0, 2)}</span>
            {parseDate(date).getDate()}
          </h3>
        ))}
      </div>
      {free.some((f) => f.length > 0) && (
        <div className="week-free">
          <small>any time</small>
          {free.map((items, i) => (
            <div key={days[i].date}>
              {items.map((item) => <Entry key={item.task.id} item={item} onOpen={onOpen} />)}
            </div>
          ))}
        </div>
      )}
      <div className="week-body">
        <div className="week-hours" aria-hidden="true">
          {hours.map((h) => <span key={h}>{String(h).padStart(2, '0')}</span>)}
        </div>
        {days.map(({ date, cycle }, i) => (
          <div key={date} className="week-day" role="group" aria-label={`${weekday(date)}, by the hour`} data-today={date === today} data-cycle={cycle} onClick={(e) => addAt(e, date)}>
            {spots[i].map(({ item, from, to, lane, lanes }) => (
              <Entry
                key={item.task.id}
                item={item}
                onOpen={onOpen}
                style={{ '--from': (from - first * 60) / 60, '--long': (to - from) / 60, '--lane': lane, '--lanes': lanes } as CSSProperties}
                short={to - from < 45 && lanes === 1}
                narrow={lanes > 1}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

export const spoken = ({ task }: Item) => [task.title, task.time, task.done && 'done'].filter(Boolean).join(', ')

function Entry({ item, onOpen, style, short, narrow }: { item: Item; onOpen(item: Item): void; style?: CSSProperties; short?: boolean; narrow?: boolean }) {
  const { task, series } = item
  return (
    <button type="button" className="entry" style={style} data-life={task.life ?? undefined} data-done={task.done} data-short={short} data-narrow={narrow} aria-label={spoken(item)} onClick={() => onOpen(item)}>
      <b>{series?.birthday && <Icon name="Cake" />}{task.title}</b>
      {task.time && <small>{task.time}</small>}
    </button>
  )
}
