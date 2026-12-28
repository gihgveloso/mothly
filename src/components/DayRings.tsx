import type { DayState } from '../core/types'

const TONES = ['rose', 'water', 'mint'] as const

export function DayRings({ state, waterGoal }: { state: DayState; waterGoal: number }) {
  const routines = state.tasks.filter((t) => t.routineId)
  const done = (list: typeof routines) => list.filter((t) => t.done).length
  const rings = [
    { name: 'Day plan', have: done(state.tasks), of: state.tasks.length, unit: 'done' },
    { name: 'Water', have: state.log.waterGlasses, of: waterGoal, unit: 'glasses' },
    { name: 'Every day', have: done(routines), of: routines.length, unit: 'done' },
  ].map((ring, i) => ({ ...ring, tone: TONES[i], share: ring.of ? Math.min(ring.have / ring.of, 1) : 0 }))

  return (
    <section className="card rings" aria-label="Day rings">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        {rings.map(({ name, tone, share }, i) => {
          const r = 52 - i * 15
          const length = 2 * Math.PI * r
          return (
            <g key={name} className={tone} transform="rotate(-90 60 60)">
              <circle className="track" cx="60" cy="60" r={r} />
              <circle className="arc" cx="60" cy="60" r={r} strokeDasharray={length} strokeDashoffset={length * (1 - share)} opacity={share ? 1 : 0} />
            </g>
          )
        })}
      </svg>
      <ul>
        {rings
          .filter((r) => r.of > 0)
          .map(({ name, tone, have, of, unit, share }) => (
            <li key={name} className={tone}>
              <div>
                <b>{name}</b>
                <small>{`${have} of ${of} ${unit}`}</small>
              </div>
              <span>{`${Math.round(share * 100)}%`}</span>
            </li>
          ))}
      </ul>
    </section>
  )
}
