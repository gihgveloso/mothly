interface Props {
  glasses: number
  goal: number
  onAdd(glasses: number): void
}

export function WaterGlass({ glasses, goal, onAdd }: Props) {
  const level = 92 - 74 * Math.min(glasses / goal, 1)
  return (
    <section className="card gauge" aria-label="Water">
      <h2>Water</h2>
      <button type="button" className="glass" aria-label="Add a glass of water" onClick={() => onAdd(1)}>
        <svg viewBox="0 0 84 100" aria-hidden="true">
          <clipPath id="glass-shape">
            <path d="M10 8h64l-7 78a8 8 0 0 1-8 7H25a8 8 0 0 1-8-7z" />
          </clipPath>
          <g clipPath="url(#glass-shape)">
            <rect className="glass-back" width="84" height="100" />
            <g className="water" style={{ transform: `translateY(${level}px)` }}>
              <path d="M-84 4q10.500-6 21 0t21 0 21 0 21 0 21 0 21 0 21 0 21 0V104H-84z" />
            </g>
          </g>
          <path className="glass-edge" d="M10 8h64l-7 78a8 8 0 0 1-8 7H25a8 8 0 0 1-8-7z" />
        </svg>
      </button>
      <p>{`${glasses} of ${goal} ${goal === 1 ? 'glass' : 'glasses'}`}</p>
      <button type="button" className="quiet" disabled={glasses === 0} onClick={() => onAdd(-1)}>
        Take a glass back
      </button>
    </section>
  )
}
