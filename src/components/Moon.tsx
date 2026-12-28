import { useId } from 'react'
import { MOON } from '../art'
import type { MoonPhase } from '../core/blocks'

const R = 44
const CRATERS = [[-14, -16, 9], [10, -22, 6], [16, 4, 10], [-20, 10, 6], [-2, 22, 8], [4, -4, 4], [24, -14, 4], [-28, -8, 4], [18, 26, 4]]
const STARS = [[0, -58, 1.2], [44, -40, 0.8], [57, -6, 1], [52, 30, 1.3], [27, 53, 1], [-32, 50, 1.2], [-58, 14, 1], [-50, -30, 0.8]]

/** The lit part: the bright edge, closed by the line where the shadow begins. */
function litPath({ lit, waxing }: MoonPhase) {
  const bright = waxing ? 1 : 0
  const bulge = lit > 0.5 ? bright : 1 - bright
  return `M0 ${-R}A${R} ${R} 0 0 ${bright} 0 ${R}A${Math.abs(1 - 2 * lit) * R} ${R} 0 0 ${bulge} 0 ${-R}z`
}

export function Moon(phase: MoonPhase) {
  const id = useId()
  return (
    <svg className="moon-picture" viewBox="-62 -62 124 124" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}s`} cx="0.36" cy="0.34" r="0.8">
          <stop offset="0" stopColor="#fffaf3" />
          <stop offset="0.6" stopColor="#ece0ee" />
          <stop offset="1" stopColor="#cdb9d8" />
        </radialGradient>
        <filter id={`${id}b`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.6" />
        </filter>
        <clipPath id={`${id}c`}>
          <circle r={R} />
        </clipPath>
        <mask id={`${id}m`}>
          <path d={litPath(phase)} fill="#fff" filter={`url(#${id}b)`} />
        </mask>
      </defs>
      {STARS.map(([x, y, r]) => (
        <circle key={`${x}${y}`} className="moon-star" cx={x} cy={y} r={r} />
      ))}
      <circle className="moon-dark" r={R} />
      <g clipPath={`url(#${id}c)`}>
        <g mask={`url(#${id}m)`}>
          {MOON ? (
            <image href={MOON} x={-R} y={-R} width={2 * R} height={2 * R} />
          ) : (
            <>
              <circle r={R} fill={`url(#${id}s)`} />
              <g filter={`url(#${id}b)`} fill="#b79fc6" opacity="0.5">
                {CRATERS.map(([x, y, r]) => (
                  <circle key={`${x}${y}`} cx={x} cy={y} r={r} />
                ))}
              </g>
            </>
          )}
        </g>
      </g>
      <circle className="moon-edge" r={R} />
    </svg>
  )
}
