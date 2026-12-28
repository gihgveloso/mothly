import { useState } from 'react'
import { GLASS } from '../art'

interface Props {
  glasses: number
  goal: number
  onAdd(glasses: number): void
}

const WAVE = `M-84 4${'q10.500-6 21 0t21 0'.repeat(6)}V130H-84z`

export function WaterGlass({ glasses, goal, onAdd }: Props) {
  // Each change starts the movement again; opening the screen doesn't.
  const [last, setLast] = useState({ glasses, turn: 0, poured: 0 })
  if (last.glasses !== glasses) setLast({ glasses, turn: last.turn + 1, poured: Math.max(0, glasses - last.glasses) })

  const level = 86 - 70 * Math.min(glasses / goal, 1)
  return (
    <section className="card drink" aria-label="Water">
      <div className="row between">
        <h2>Water</h2>
        <p>
          <span className="dots">{glasses}</span>
          {` of ${goal} ${goal === 1 ? 'glass' : 'glasses'}`}
        </p>
      </div>
      <button type="button" className="glass" aria-label="Add a glass of water" onClick={() => onAdd(1)}>
        <img src={GLASS} alt="" />
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <clipPath id="glass-shape">
            <path d="M15 6h70l-8.500 74q-.5 4-4.500 4H28q-4 0-4.500-4z" />
          </clipPath>
          {last.poured > 0 && (
            <rect key={last.turn} className="stream" data-long={last.poured > 1} x="47.5" y="-9" width="5" height={level + 13} rx="2.500" />
          )}
          <g clipPath="url(#glass-shape)">
            <g className="level" style={{ transform: `translateY(${level}px)` }}>
              <g key={last.turn} className={last.turn ? 'slosh' : undefined}>
                <path className="wave back" d={WAVE} />
                <path className="wave" d={WAVE} />
                {last.poured > 0 &&
                  [40, 48, 55, 61].map((x, i) => (
                    <circle key={x} className="bubble" cx={x} cy={22 - i * 2} r={1.2 + (i % 3) * 0.5} style={{ animationDelay: `${0.35 + i * 0.16}s` }} />
                  ))}
              </g>
            </g>
          </g>
        </svg>
        <img src={GLASS} alt="" className="shine" />
      </button>
      <div className="segments" aria-hidden="true">
        {Array.from({ length: goal }, (_, i) => (
          <i key={i} data-on={i < glasses} />
        ))}
      </div>
      <div className="pour">
        <button type="button" className="chip" aria-label="Take a glass back" disabled={glasses === 0} onClick={() => onAdd(-1)}>
          −
        </button>
        <button type="button" className="chip" onClick={() => onAdd(1)} aria-label="One more glass">
          + glass
        </button>
        <button type="button" className="chip" onClick={() => onAdd(2)} aria-label="Add a 500 ml bottle, two glasses">
          + bottle
        </button>
      </div>
    </section>
  )
}
