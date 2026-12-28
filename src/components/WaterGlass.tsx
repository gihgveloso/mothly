import { GLASS } from '../art'
import { useWater } from './useWater'

interface Props {
  glasses: number
  goal: number
  onAdd(glasses: number): void
}

export function WaterGlass({ glasses, goal, onAdd }: Props) {
  const level = 86 - 70 * Math.min(glasses / goal, 1)
  const { front, behind } = useWater(level)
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
          <g clipPath="url(#glass-shape)">
            <path ref={behind} className="wave back" />
            <path ref={front} className="wave" />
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
