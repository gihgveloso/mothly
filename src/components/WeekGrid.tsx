import { useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { parseDate, toTime } from '../core/date'
import { placed, type Item } from '../core/series'
import { dayAndMonth, weekday } from '../core/words'
import { Icon } from './Icon'
import { useDrag, type Spot } from './useDrag'

interface Props {
  days: { date: string; items: Item[]; cycle: boolean }[]
  today: string
  onOpen(item: Item): void
  onAdd(date: string, time: string): void
  onMove(item: Item, to: Spot): void
}

const QUARTER = 15

/** Some days with their hours. A click on an empty place starts something new there, and things can be dragged. */
export function WeekGrid({ days, today, onOpen, onAdd, onMove }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const spots = days.map((d) => placed(d.items))
  const all = spots.flat()
  const first = Math.floor(Math.min(7 * 60, ...all.map((p) => p.from)) / 60)
  const last = Math.ceil(Math.max(22 * 60, ...all.map((p) => p.to)) / 60)
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const free = days.map((d) => d.items.filter((i) => !i.task.time))

  function locate(x: number, y: number, grab: number): Spot | null {
    const columns = [...(root.current?.querySelectorAll<HTMLElement>('.week-day') ?? [])]
    const boxes = columns.map((c) => c.getBoundingClientRect())
    const i = boxes.findIndex((b) => x >= b.left && x < b.right)
    if (i < 0) return null
    const { top, height } = boxes[i]
    const heads = root.current?.querySelector('.week-heads')?.getBoundingClientRect().bottom ?? 0
    // Over the names of the days, or the row below them, it has no time.
    if (y < Math.max(top, heads)) return { date: days[i].date, time: null }
    const minutes = first * 60 + ((y - grab - top) / height) * hours.length * 60
    return { date: days[i].date, time: toTime(Math.min(1440 - QUARTER, Math.max(0, Math.round(minutes / QUARTER) * QUARTER))) }
  }
  const { dragging, start, onClickCapture } = useDrag({ locate, onDrop: onMove, scroller: () => (root.current && root.current.scrollHeight > root.current.clientHeight + 1 && getComputedStyle(root.current).overflowY === 'auto' ? root.current : null) })
  const lifted = dragging?.item.task.id
  const to = dragging?.to
  const ghost = dragging && to ? { ...dragging.item, task: { ...dragging.item.task, ...to } } : null
  const [ghostSpot] = ghost ? placed([ghost]) : []

  function addAt(event: MouseEvent<HTMLDivElement>, date: string) {
    if (event.target !== event.currentTarget) return
    const box = event.currentTarget.getBoundingClientRect()
    const minutes = first * 60 + ((event.clientY - box.top) / box.height) * hours.length * 60
    onAdd(date, toTime(Math.min(23 * 60 + 30, Math.floor(minutes / 30) * 30)))
  }

  return (
    <div ref={root} className="card week-grid" data-dragging={Boolean(dragging)} data-days={days.length} style={{ '--hours': hours.length, '--days': days.length } as CSSProperties} onClickCapture={onClickCapture}>
      <div className="week-heads">
        <span />
        {days.map(({ date, cycle }) => (
          <h3 key={date} data-today={date === today} data-cycle={cycle} aria-label={`${weekday(date)}, ${dayAndMonth(date)}`}>
            <span>{weekday(date).slice(0, 2)}</span>
            {parseDate(date).getDate()}
          </h3>
        ))}
      </div>
      <div className="week-free">
        <small>any time</small>
        {free.map((items, i) => (
          <div key={days[i].date}>
            {items.map((item) => <Entry key={item.task.id} item={item} onOpen={onOpen} onLift={start} lifted={item.task.id === lifted} />)}
            {ghost && to?.date === days[i].date && !to.time && <Ghost item={ghost} />}
          </div>
        ))}
      </div>
      <div className="week-body">
        <div className="week-hours" aria-hidden="true">
          {hours.map((h) => <span key={h}>{String(h).padStart(2, '0')}</span>)}
        </div>
        {days.map(({ date, cycle }, i) => (
          <div key={date} className="week-day" role="group" aria-label={`${weekday(date)}, by the hour`} data-date={date} data-today={date === today} data-cycle={cycle} onClick={(e) => addAt(e, date)}>
            {spots[i].map(({ item, from, to, lane, lanes }) => (
              <Entry
                key={item.task.id}
                item={item}
                onOpen={onOpen}
                onLift={start}
                lifted={item.task.id === lifted}
                style={{ '--from': (from - first * 60) / 60, '--long': (to - from) / 60, '--lane': lane, '--lanes': lanes } as CSSProperties}
                short={to - from < 45 && lanes === 1}
                narrow={lanes > 1}
              />
            ))}
            {ghost && ghostSpot && to?.date === date && (
              <Ghost item={ghost} style={{ '--from': (ghostSpot.from - first * 60) / 60, '--long': (ghostSpot.to - ghostSpot.from) / 60, '--lane': 0, '--lanes': 1 } as CSSProperties} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export const spoken = ({ task }: Item) => [task.title, task.time, task.done && 'done'].filter(Boolean).join(', ')

/** Where it will land. */
function Ghost({ item: { task }, style }: { item: Item; style?: CSSProperties }) {
  return (
    <div className="entry ghost" style={style} data-life={task.life ?? undefined} aria-hidden="true">
      <b>{task.title}</b>
      {task.time && <small>{task.time}</small>}
    </div>
  )
}

interface EntryProps {
  item: Item
  onOpen(item: Item): void
  onLift(event: PointerEvent, item: Item): void
  lifted: boolean
  style?: CSSProperties
  short?: boolean
  narrow?: boolean
}

function Entry({ item, onOpen, onLift, lifted, style, short, narrow }: EntryProps) {
  const { task, series } = item
  return (
    <button
      type="button"
      className="entry"
      style={style}
      data-life={task.life ?? undefined}
      data-done={task.done}
      data-short={short}
      data-narrow={narrow}
      data-lifted={lifted}
      aria-label={spoken(item)}
      onClick={() => onOpen(item)}
      onPointerDown={(e) => onLift(e, item)}
    >
      <b>{series?.birthday && <Icon name="Cake" />}{task.title}</b>
      {task.time && <small>{task.time}</small>}
    </button>
  )
}
