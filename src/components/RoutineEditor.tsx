import type { Routine } from '../data/day'

export const newRoutine = (over: Partial<Routine> = {}): Routine => ({
  id: crypto.randomUUID(),
  title: '',
  time: null,
  durationMin: 10,
  kind: 'flexible',
  ...over,
})

/** What is worth saving: trimmed names, and no blank lines. */
export const cleanRoutines = (routines: Routine[]) =>
  routines.map((r) => ({ ...r, title: r.title.trim() })).filter((r) => r.title)

interface Props {
  routines: Routine[]
  onChange(routines: Routine[]): void
}

export function RoutineEditor({ routines, onChange }: Props) {
  const edit = (id: string, change: Partial<Routine>) =>
    onChange(routines.map((r) => (r.id === id ? { ...r, ...change } : r)))

  return (
    <div className="stack">
      {routines.length > 0 && (
        <ul className="routines">
          {routines.map((r, i) => (
            <li key={r.id}>
              <div className="routine-name">
                <input
                  aria-label={`Name of routine ${i + 1}`}
                  placeholder="Name it your way"
                  maxLength={200}
                  value={r.title}
                  onChange={(e) => edit(r.id, { title: e.target.value })}
                />
                <button
                  type="button"
                  className="round"
                  aria-label={`Remove ${r.title || `routine ${i + 1}`}`}
                  onClick={() => onChange(routines.filter((x) => x.id !== r.id))}
                >
                  ×
                </button>
              </div>
              <div className="routine-when">
                <input
                  type="time"
                  aria-label={`Time of routine ${i + 1}`}
                  value={r.time ?? ''}
                  onChange={(e) => edit(r.id, { time: e.target.value || null })}
                />
                <select
                  aria-label={`Length of routine ${i + 1}`}
                  value={r.durationMin}
                  onChange={(e) => edit(r.id, { durationMin: Number(e.target.value) })}
                >
                  {[...new Set([5, 10, 15, 20, 30, 40, 50, 60, 90, 120, r.durationMin])]
                    .sort((a, b) => a - b)
                    .map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                </select>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={r.kind === 'fixed'}
                  onChange={(e) => edit(r.id, { kind: e.target.checked ? 'fixed' : 'flexible' })}
                />
                Never move or skip it
              </label>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="secondary" onClick={() => onChange([...routines, newRoutine()])}>
        Add a routine
      </button>
    </div>
  )
}
