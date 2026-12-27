const R = 30
const LENGTH = 2 * Math.PI * R

export function ScoreRing({ score }: { score: number }) {
  return (
    <div className="score" role="img" aria-label={`Day score: ${score} out of 100`}>
      <svg viewBox="0 0 72 72" aria-hidden="true">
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
      <span className="dots" aria-hidden="true">{score}</span>
    </div>
  )
}
