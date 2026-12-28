import { art } from '../art'
import { groupTasks } from '../core/timeline'
import type { Task } from '../core/types'
import { duration } from '../core/words'

interface Props {
  tasks: Task[]
  nextId: string | null
  onToggle(task: Task): void
  onOpen(task: Task): void
}

export function Timeline({ tasks, nextId, onToggle, onOpen }: Props) {
  if (!tasks.length) {
    return (
      <div className="card empty">
        <img src={art('dia-vazio')} alt="" />
        <p>Nothing here yet. Add a task and it will find its place in the day.</p>
      </div>
    )
  }
  return (
    <div className="timeline">
      {groupTasks(tasks).map((group) => (
        <section key={group.name}>
          <h3 id={`part-${group.name}`}>{group.name}</h3>
          <ul aria-labelledby={`part-${group.name}`}>
            {group.tasks.map((task) => (
              <li key={task.id} data-kind={task.kind} data-done={task.done} data-next={task.id === nextId}>
                <span className="dots when">{task.time ?? ''}</span>
                <i className="bead" aria-hidden="true" />
                <button type="button" className="open-task" aria-label={`Edit ${task.title}`} onClick={() => onOpen(task)}>
                  {task.id === nextId && <span className="next">Next</span>}
                  <span className="title">{task.title}</span>
                  <small>
                    {duration(task.durationMin)}
                    {task.kind === 'fixed' && ', stays put'}
                  </small>
                </button>
                <input type="checkbox" className="tick" aria-label={task.title} checked={task.done} onChange={() => onToggle(task)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
