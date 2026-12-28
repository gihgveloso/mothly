import type { DayState } from '../core/types'

const TONES = ['rose', 'water', 'mint'] as const
const PEBBLE =
  'M-6.7 1.200C-7-1.800-3.800-3.200-1.900-5 0-6.900 4.200-6.800 5.700-4c1.400 2.800 1.300 6.600-.6 8.900-2 2.300-6.600 2.300-8.800.8-1.800-1.200-2.800-2.600-3-4.500Z'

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
        <defs>
          {TONES.map((tone) => (
            <radialGradient key={tone} id={`pebble-${tone}`} className={tone} cx="0.5" cy="0.6" r="0.62">
              <stop className="core" offset="0.1" />
              <stop className="body" offset="0.62" />
              <stop className="rim" offset="1" />
            </radialGradient>
          ))}
        </defs>
        {rings.map(({ name, tone, share }, i) => {
          const r = 52 - i * 15.5
          const beads = 20 - i * 6
          // Any progress lights at least one pebble, and only a full ring lights them all.
          const lit = share === 1 ? beads : share ? Math.max(1, Math.min(beads - 1, Math.round(share * beads))) : 0
          return (
            <g key={name} className={tone}>
              {Array.from({ length: beads }, (_, k) => {
                const turn = (k / beads) * 2 * Math.PI
                const x = 60 + r * Math.sin(turn)
                const y = 60 - r * Math.cos(turn)
                return (
                  <g key={k} className="pebble" data-on={k < lit} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}>
                    {/* The same stone, turned a little each time so no two neighbours look alike. */}
                    <path d={PEBBLE} transform={`rotate(${(k * 137 + i * 50) % 360})`} fill={k < lit ? `url(#pebble-${tone})` : undefined} />
                    <ellipse className="glint" cx="2.200" cy="-3" rx="1.500" ry="0.900" transform="rotate(35 2.200 -3)" />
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
