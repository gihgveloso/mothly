import { MEDS_PAIR } from '../art'
import { Icon } from '../components/Icon'
import type { Task } from '../core/types'
import { AddButton, Block } from './Block'

export function Meds({ tasks, onToggle, onAdd }: { tasks: Task[]; onToggle(task: Task): void; onAdd(): void }) {
  const done = tasks.filter((t) => t.done).length
  return (
    <Block id="meds" side={<AddButton label="Choose meds and supplements" onClick={onAdd} />}>
      {tasks.length ? (
        <>
          <ul className="pills">
            {tasks.map((task, i) => (
              <li key={task.id}>
                <button type="button" aria-pressed={task.done} data-tint={i % 4} onClick={() => onToggle(task)}>
                  {MEDS_PAIR ? <img src={MEDS_PAIR} alt="" /> : <span className="pill-pair"><i /><i /></span>}
                  <span className="taken">{task.done && <Icon name="Check" />}</span>
                  <small>{task.time ?? 'any time'}</small>
                  <b>{task.title}</b>
                </button>
              </li>
            ))}
          </ul>
          <progress value={done} max={tasks.length} aria-label={`${done} of ${tasks.length} taken`} />
        </>
      ) : (
        <>
          <p className="soft">Pick which of your daily routines belong here. Ticking one here ticks it in your day too.</p>
          <button type="button" className="secondary small" onClick={onAdd}>
            <Icon name="Plus" /> Choose from my routines
          </button>
        </>
      )}
    </Block>
  )
}
