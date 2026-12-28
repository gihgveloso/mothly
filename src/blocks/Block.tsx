import type { ReactNode } from 'react'
import { BLOCK_ART, WEATHER } from '../art'
import { Icon, type IconName } from '../components/Icon'
import { BLOCKS, type BlockId } from '../core/blocks'
import type { Task } from '../core/types'

const LINE = { rings: 'Rings' } as Record<string, IconName>

export function BlockIcon({ id }: { id: BlockId | 'rings' }) {
  const picture = id === 'feel' ? WEATHER('partly') : BLOCK_ART(id)
  return picture ? <img className="block-icon" src={picture} alt="" /> : <span className="block-icon"><Icon name={LINE[id] ?? (id as IconName)} /></span>
}

/** These speak for themselves: the name is enough. */
const PLAIN: BlockId[] = ['cycle', 'goals', 'lists']

interface Props {
  id: BlockId
  /** What the block is called on screen, when it isn't its usual name. */
  label?: string
  side?: ReactNode
  children: ReactNode
}

export function Block({ id, label = BLOCKS[id], side, children }: Props) {
  return (
    <section className={`card block block-${id}`} id={`block-${id}`} tabIndex={-1} aria-label={label}>
      <header>
        {!PLAIN.includes(id) && <BlockIcon id={id} />}
        <h2>{label}</h2>
        {side && <div className="block-side">{side}</div>}
      </header>
      <div className="block-body">{children}</div>
    </section>
  )
}

export const AddButton = ({ label, onClick }: { label: string; onClick(): void }) => (
  <button type="button" className="round tiny" aria-label={label} onClick={onClick}>
    <Icon name="Plus" />
  </button>
)

export const Badge = ({ children }: { children: ReactNode }) => (
  <span className="badge">
    <Icon name="Trend" />
    {children}
  </span>
)

export function Checklist({ tasks, onToggle }: { tasks: Task[]; onToggle(task: Task): void }) {
  if (!tasks.length) return null
  return (
    <ul className="checklist">
      {tasks.map((task) => (
        <li key={task.id} data-done={task.done}>
          <label>
            <input type="checkbox" className="tick" checked={task.done} onChange={() => onToggle(task)} />
            <span className="title">{task.title}</span>
          </label>
          {task.time && <small>{task.time}</small>}
        </li>
      ))}
    </ul>
  )
}
