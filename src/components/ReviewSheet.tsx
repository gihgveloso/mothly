import type { DayState } from '../core/types'
import { MOOD_NAMES, count, duration } from '../core/words'
import { Sheet } from './Sheet'

export function ReviewSheet({ state, canMove, onMove, onClose }: { state: DayState; canMove: boolean; onMove(): void; onClose(): void }) {
  const done = state.tasks.filter((t) => t.done)
  const open = state.tasks.filter((t) => !t.done)
  const { log } = state
  const notes = [
    log.waterGlasses > 0 && `${count(log.waterGlasses, 'glass', 'glasses')} of water`,
    log.sleepMin !== null && `${duration(log.sleepMin)} of sleep`,
    log.mood && `${MOOD_NAMES[log.mood].toLowerCase()} inside`,
  ].filter(Boolean)
  return (
    <Sheet title="Looking back at today" onClose={onClose}>
      <p>{done.length ? `You did ${count(done.length, 'thing')}.` : 'Nothing ticked today, and that’s allowed.'}</p>
      {done.length > 0 && <ul className="plain">{done.map((t) => <li key={t.id}>{t.title}</li>)}</ul>}
      {notes.length > 0 && <p className="soft">{`Also ${notes.join(', ')}.`}</p>}
      {open.length > 0 && (
        <>
          <p>{`Still open: ${open.map((t) => t.title).join(', ')}.`}</p>
          {canMove && (
            <button type="button" className="primary" onClick={onMove}>
              Leave the rest for tomorrow
            </button>
          )}
        </>
      )}
      <button type="button" className="quiet" onClick={onClose}>
        Close
      </button>
    </Sheet>
  )
}
