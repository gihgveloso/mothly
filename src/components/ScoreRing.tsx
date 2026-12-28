const R = 30
const LENGTH = 2 * Math.PI * R

export function ScoreRing({ score }: { score: number }) {
  return (
    <div className="score" role="img" aria-label={`Day score: ${score} out of 100`}>
      <svg viewBox="0 0 72 72" aria-hidden="true">
        <defs>
          <linearGradient id="score-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f6a5bf" />
            <stop offset="1" stopColor="#cbb4ff" />
          </linearGradient>
        </defs>
        <circle className="track" cx="36" cy="36" r={R} />
        <circle
          className="fill"
          cx="36"
          cy="36"
          r={R}
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - score / 100)}
          opacity={score ? 1 : 0}
        />
      </svg>
      <p aria-hidden="true">
        <b>{score}</b>
        <small>score</small>
      </p>
    </div>
  )
}
