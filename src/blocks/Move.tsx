import { useRef, useState, type PointerEvent } from 'react'
import { Confetti } from '../components/Confetti'
import { Icon } from '../components/Icon'
import { level } from '../core/blocks'
import type { Task } from '../core/types'
import { AddButton, Badge, Block, Checklist } from './Block'
import { DayStrip } from './LastDays'

interface Props {
  date: string
  done: boolean
  /** The week on screen, from Monday. */
  days: { date: string; workout: boolean }[]
  goal: number
  tasks: Task[]
  onDone(done: boolean): void
  onGoal(goal: number): void
  onToggle(task: Task): void
  onAdd(): void
}

export function Move({ date, done, days, goal, tasks, onDone, onGoal, onToggle, onAdd }: Props) {
  const [editing, setEditing] = useState(false)
  const week = days.filter((d) => d.workout).length
  const badge = level(week ? [week] : [], goal)
  return (
    <Block id="move" side={<AddButton label="Choose what moves you" onClick={onAdd} />}>
      <div className="row">
        {badge && <Badge>{badge}</Badge>}
        <button type="button" className="link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {`${week} of ${goal} workouts this week`}
        </button>
      </div>
      {editing && (
        <div className="stepper">
          <button type="button" aria-label="One workout less" disabled={goal <= 1} onClick={() => onGoal(goal - 1)}>−</button>
          <output><span className="dots">{goal}</span> a week</output>
          <button type="button" aria-label="One workout more" disabled={goal >= 14} onClick={() => onGoal(goal + 1)}>+</button>
        </div>
      )}
      <DayStrip
        label="Workouts this week"
        now={date}
        days={days.map((d) => ({ date: d.date, said: d.workout ? 'workout done' : 'no workout', mark: <i className="tick-day" data-on={d.workout}>{d.workout && <Icon name="Check" />}</i> }))}
      />
      <div className="row between">
        <span className="dots workout">Workout</span>
        {done && (
          <button type="button" className="link" aria-label="Undo the workout" onClick={() => onDone(false)}>
            Undo
          </button>
        )}
      </div>
      <Slide done={done} onDone={() => onDone(true)} />
      <Checklist tasks={tasks} onToggle={onToggle} />
    </Block>
  )
}

function Slide({ done, onDone }: { done: boolean; onDone(): void }) {
  const [x, setX] = useState<number | null>(null)
  const [party, setParty] = useState(false)
  const start = useRef(0)
  const track = useRef<HTMLDivElement>(null)
  const room = () => (track.current?.clientWidth ?? 0) - 64

  function finish() {
    setX(null)
    setParty(true)
    onDone()
  }
  function move(event: PointerEvent) {
    if (x !== null) setX(Math.min(room(), Math.max(0, event.clientX - start.current)))
  }
  return (
    <div ref={track} className="slide" data-done={done}>
      <span>{done ? 'Done, lovely' : 'slide to complete'}</span>
      {!done && (
        <button
          type="button"
          aria-label="Complete the workout"
          data-dragging={x !== null}
          style={{ transform: `translateX(${x ?? 0}px)` }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            start.current = e.clientX
            setX(0)
          }}
          onPointerMove={move}
          onPointerUp={() => (x !== null && x > room() * 0.75 ? finish() : setX(null))}
          onPointerCancel={() => setX(null)}
          onClick={(e) => e.detail === 0 && finish()}
        >
          <Icon name="Arrow" />
        </button>
      )}
      {done && <span className="slide-tick"><Icon name="Check" /></span>}
      {done && party && <Confetti />}
    </div>
  )
}
