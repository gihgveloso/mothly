import { useState } from 'react'
import type { DayState } from '../core/types'
import { Icon } from './Icon'

const TONES = ['rose', 'water', 'mint'] as const
export function DayRings({ state, waterGoal }: { state: DayState; waterGoal: number }) {
  const routines = state.tasks.filter((t) => t.routineId)
  const done = (list: typeof routines) => list.filter((t) => t.done).length
  const rings = [
    { name: 'Day plan', have: done(state.tasks), of: state.tasks.length, unit: 'done' },
    { name: 'Water', have: state.log.waterGlasses, of: waterGoal, unit: 'glasses' },
    { name: 'Every day', have: done(routines), of: routines.length, unit: 'done' },
  ].map((ring, i) => ({ ...ring, tone: TONES[i], share: ring.of ? Math.min(ring.have / ring.of, 1) : 0 }))

  const [copied, setCopied] = useState(false)
  async function share() {
    const text = `My day so far\n${rings.filter((r) => r.of > 0).map((r) => `${r.name} ${r.have} of ${r.of}`).join('\n')}`
    try {
      if (navigator.share) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      // Closing the share window is not a problem to report.
    }
  }

  return (
    <section className="card rings" aria-label="Day rings">
      <header className="row between">
        <h2>Day rings</h2>
        <button type="button" className="round tiny" aria-label="Share my day" onClick={share}>
          <Icon name={copied ? 'Check' : 'Share'} />
        </button>
      </header>
      <div className="rings-body">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          {TONES.map((tone) => (
            <radialGradient key={tone} id={`pearl-${tone}`} className={tone} cx="0.5" cy="0.5" r="0.5">
              <stop className="core" offset="0.1" />
              <stop className="body" offset="0.62" />
              <stop className="rim" offset="1" />
            </radialGradient>
          ))}
        </defs>
        {rings.map(({ name, tone, share }, i) => {
          const r = 54 - i * 12.5
          const beads = 30 - i * 7
          // Any progress lights at least one pearl, and only a full ring lights them all.
          const lit = share === 1 ? beads : share ? Math.max(1, Math.min(beads - 1, Math.round(share * beads))) : 0
          return (
            <g key={name} className={tone}>
              {Array.from({ length: beads }, (_, k) => {
                const turn = (k / beads) * 2 * Math.PI
                const x = 60 + r * Math.sin(turn)
                const y = 60 - r * Math.cos(turn)
                return (
                  <g key={k} className="pearl" data-on={k < lit} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}>
                    <ellipse
                      rx={k < lit ? 4.3 : 2.4}
                      ry={k < lit ? 3.9 : 2.2}
                      transform={`rotate(${(k * 137) % 360})`}
                      fill={k < lit ? `url(#pearl-${tone})` : undefined}
                    />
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
      </div>
    </section>
  )
}
