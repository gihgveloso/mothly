import { useEffect, useState } from 'react'
import type { Task } from '../core/types'
import { duration } from '../core/words'
import { Icon } from './Icon'

export interface Focus {
  id: string
  /** When it started, in milliseconds. */
  start: number
}

interface Props {
  task: Task | null
  /** Its time has passed and it is still open. */
  late: boolean
  focus: Focus | null
  onStart(task: Task): void
  onStop(): void
  onFinish(task: Task): void
}

/** The bar with the closest task, which turns into a timer once it starts. */
export function NextUp({ task, late, focus, onStart, onStop, onFinish }: Props) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!focus) return
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [focus])

  if (!task) return <p className="next-up all-done">Everything for today is done.</p>
  if (focus) {
    const total = task.durationMin * 60
    const spent = Math.max(0, Math.floor((now - focus.start) / 1000))
    const left = Math.abs(total - spent)
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
    return (
      <div className="next-up running" style={{ '--share': `${Math.min(100, (spent / total) * 100)}%` } as React.CSSProperties}>
        <div>
          <small>{spent > total ? 'Over by' : 'Time left'}</small>
          <p><span className="dots" role="timer">{clock}</span> {task.title}</p>
        </div>
        <button type="button" className="round" aria-label="Stop the timer" onClick={onStop}>×</button>
        <button type="button" className="round rose" aria-label={`Finish ${task.title}`} onClick={() => onFinish(task)}>
          <Icon name="Check" />
        </button>
      </div>
    )
  }
  return (
    <div className="next-up">
      <div>
        <small>{late ? 'Still to do, whenever you can' : 'Coming up'}</small>
        <p>{[task.time, task.title].filter(Boolean).join(' ')}, {duration(task.durationMin)}</p>
      </div>
      <button type="button" className="round rose" aria-label={`Start ${task.title} now`} onClick={() => onStart(task)}>
        <Icon name="Arrow" />
      </button>
    </div>
  )
}
