import { MOODS, type Mood } from '../core/types'
import { MOOD_NAMES } from '../core/words'

const CLOUD = 'M12 30a7 7 0 0 1 .6-14 10 10 0 0 1 19-1A7.600 7.600 0 0 1 32 30z'
const ART: Record<Mood, { cloud?: string; sun?: [number, number, number]; lines?: string }> = {
  stormy: { cloud: CLOUD, lines: 'M23 27l-5 8h6l-4 7' },
  rainy: { cloud: CLOUD, lines: 'M15 34l-2 5M23 34l-2 5M31 34l-2 5' },
  cloudy: { cloud: CLOUD },
  partly: { cloud: CLOUD, sun: [31, 13, 7] },
  sunny: { sun: [22, 22, 9], lines: 'M22 5v4M22 35v4M5 22h4M35 22h4M10 10l3 3M31 31l3 3M34 10l-3 3M13 31l-3 3' },
}

export function MoodWeather({ mood, onPick }: { mood: Mood | null; onPick(mood: Mood): void }) {
  return (
    <fieldset className="card moods">
      <legend>How’s the weather inside?</legend>
      {MOODS.map((m) => {
        const { cloud, sun, lines } = ART[m]
        return (
          <label key={m}>
            <input type="radio" name="mood" checked={mood === m} onChange={() => onPick(m)} />
            <svg viewBox="0 0 44 44" aria-hidden="true">
              {sun && <circle className="sun" cx={sun[0]} cy={sun[1]} r={sun[2]} />}
              {cloud && <path className="cloud" d={cloud} />}
              {lines && <path className="lines" d={lines} />}
            </svg>
            {MOOD_NAMES[m]}
          </label>
        )
      })}
    </fieldset>
  )
}
