import type { PointerEvent } from 'react'
import { repeatInWords, type Item } from '../core/series'
import { duration } from '../core/words'
import { Icon } from './Icon'
import { LIFE_NAMES } from './LifePicker'

interface Props {
  label: string
  items: Item[]
  /** A day ahead can be arranged, but not ticked yet. */
  canTick: boolean
  onOpen(item: Item): void
  onTick(item: Item): void
  onLift?(event: PointerEvent, item: Item): void
  /** The one in the air. */
  lifted?: string
}

/** What is on one day, in order. */
export function DayList({ label, items, canTick, onOpen, onTick, onLift, lifted }: Props) {
  return (
    <ul className="day-list" aria-label={label}>
      {items.map((item) => {
        const { task, series } = item
        const about = [task.time && duration(task.durationMin), task.life && LIFE_NAMES[task.life], series && repeatInWords(series), task.routineId && 'Routine'].filter(Boolean).join(', ')
        return (
          <li key={task.id} data-life={task.life ?? undefined} data-done={task.done} data-lifted={task.id === lifted}>
            <span className="dots when">{task.time ?? <small>any</small>}</span>
            <button type="button" className="open-item" aria-label={`Edit ${task.title}`} onClick={() => onOpen(item)} onPointerDown={onLift && ((e) => onLift(e, item))}>
              <b>{series?.birthday && <Icon name="Cake" />}{task.title}</b>
              {about && <small>{about}</small>}
            </button>
            {canTick && <input type="checkbox" className="tick" aria-label={task.title} checked={task.done} onChange={() => onTick(item)} />}
          </li>
        )
      })}
    </ul>
  )
}
