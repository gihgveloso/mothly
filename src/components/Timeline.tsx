import { useEffect, useRef, useState } from 'react'
import { art } from '../art'
import { groupTasks } from '../core/timeline'
import type { Task } from '../core/types'
import { duration } from '../core/words'
import { readLocal, writeLocal } from '../data/storage'
import { Icon } from './Icon'

const HIDE_DONE = 'hide-done'

function details(task: Task): string {
  if (task.kind === 'fixed') return `stays put, ${duration(task.durationMin)}`
  const { windowStart: from, windowEnd: to } = task
  const free = from && to ? `flexible ${from} to ${to}` : to ? `flexible until ${to}` : task.time ? 'flexible' : 'any time'
  return `${free}, ${duration(task.durationMin)}`
}

interface Props {
  tasks: Task[]
  nextId: string | null
  onToggle(task: Task): void
  onOpen(task: Task): void
  /** Offered on the next task. */
  onStart?(task: Task): void
}

export function Timeline({ tasks, nextId, onToggle, onOpen, onStart }: Props) {
  const [hidden, setHidden] = useState(() => readLocal<boolean>(HIDE_DONE) ?? false)
  const done = tasks.filter((t) => t.done).length
  const list = useRef<HTMLDivElement>(null)
  // On the computer the day scrolls inside its card: start at what comes next.
  useEffect(() => {
    const box = list.current
    const next = box?.querySelector<HTMLElement>('[data-next="true"]')
    if (box && next && box.scrollHeight > box.clientHeight) box.scrollTop = next.offsetTop - 74
  }, [nextId])
  if (!tasks.length) {
    return (
      <div className="card empty">
        <img src={art('dia-vazio')} alt="" />
        <p>Nothing here yet. Add a task and it will find its place in the day.</p>
      </div>
    )
  }
  return (
    <div ref={list} className="timeline">
      {groupTasks(hidden ? tasks.filter((t) => !t.done) : tasks).map((group) => (
        <section key={group.name}>
          <h3 id={`part-${group.name}`}>{group.name}</h3>
          <ul aria-labelledby={`part-${group.name}`}>
            {group.tasks.map((task) => (
              <li key={task.id} data-kind={task.kind} data-done={task.done} data-next={task.id === nextId}>
                <span className="dots when">{task.time ?? <small>any</small>}</span>
                <i className="bead" aria-hidden="true" />
                <button type="button" className="open-task" aria-label={`Edit ${task.title}`} onClick={() => onOpen(task)}>
                  {task.id === nextId && <span className="next">Next</span>}
                  <span className="title">{task.title}</span>
                  {!task.done && (
                    <small>
                      <Icon name={task.kind === 'fixed' ? 'Lock' : 'Flex'} />
                      {details(task)}
                    </small>
                  )}
                </button>
                {task.id === nextId && onStart && (
                  <button type="button" className="start" aria-label={`Start ${task.title}`} onClick={() => onStart(task)}>
                    <Icon name="Play" />
                    <span>Start</span>
                  </button>
                )}
                <input type="checkbox" className="tick" aria-label={task.title} checked={task.done} onChange={() => onToggle(task)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {done > 0 && (
        <div className="row between done-row">
          <span className="soft"><Icon name="Eye" /> {`Done (${done})`}</span>
          <button
            type="button"
            className="link"
            aria-label={hidden ? 'Show what’s done' : 'Hide what’s done'}
            onClick={() => {
              setHidden(!hidden)
              writeLocal(HIDE_DONE, !hidden)
            }}
          >
            {hidden ? 'Show' : 'Hide'}
          </button>
        </div>
      )}
    </div>
  )
}
