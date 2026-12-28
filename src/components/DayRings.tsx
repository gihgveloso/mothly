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
          const r = 54 - i * 13
          const beads = 28 - i * 6
          // Any progress lights at least one bead, and only a full ring lights them all.
          const lit = share === 1 ? beads : share ? Math.max(1, Math.min(beads - 1, Math.round(share * beads))) : 0
          return (
            <g key={name} className={tone}>
              {Array.from({ length: beads }, (_, k) => {
                const turn = (k / beads) * 2 * Math.PI
                const x = 60 + r * Math.sin(turn)
                const y = 60 - r * Math.cos(turn)
                return (
                  <g key={k} className="pearl" data-on={k < lit}>
                    <circle cx={x} cy={y} r="5.200" />
                    <circle className="glint" cx={x - 1.3} cy={y - 1.5} r="1.300" />
                  </g>
                )
              })}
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
