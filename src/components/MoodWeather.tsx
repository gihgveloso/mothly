import { MOODS, type Mood } from '../core/types'
import { MOOD_NAMES } from '../core/words'

const CLOUD = 'M13 32a8 8 0 0 1 .5-16 11 11 0 0 1 21-1.500A8.800 8.800 0 0 1 35 32z'
const ART: Record<Mood, { cloud?: string; sun?: [number, number, number]; drops?: string; rays?: string; bolt?: string }> = {
  stormy: { cloud: 'dark', bolt: 'M26 26l-7 10h6l-3 8 9-11h-6l4-7z' },
  rainy: { cloud: 'dim', drops: 'M16 36l-2 5M25 36l-2 5M34 36l-2 5' },
  cloudy: { cloud: 'pale' },
  partly: { cloud: 'pale', sun: [34, 14, 9] },
  sunny: { sun: [24, 24, 10], rays: 'M24 5v4M24 39v4M5 24h4M39 24h4M10.500 10.500l3 3M34.500 34.500l3 3M37.500 10.500l-3 3M13.500 34.500l-3 3' },
}

export function MoodWeather({ mood, onPick }: { mood: Mood | null; onPick(mood: Mood): void }) {
  return (
    <fieldset className="card moods">
      <legend>How’s the weather inside?</legend>
      <svg width="0" height="0" aria-hidden="true">
        <defs>
          <linearGradient id="w-pale" x2="0.4" y2="1"><stop stopColor="#fff" /><stop offset="1" stopColor="#c5b8e6" /></linearGradient>
          <linearGradient id="w-dim" x2="0.4" y2="1"><stop stopColor="#d5d6ee" /><stop offset="1" stopColor="#7d86bd" /></linearGradient>
          <linearGradient id="w-dark" x2="0.4" y2="1"><stop stopColor="#a79cc4" /><stop offset="1" stopColor="#544a78" /></linearGradient>
          <linearGradient id="w-sun" x2="0.6" y2="1"><stop stopColor="#ffe9b0" /><stop offset="1" stopColor="#ff9fb0" /></linearGradient>
        </defs>
      </svg>
      <div>
        {MOODS.map((m) => {
          const { cloud, sun, drops, rays, bolt } = ART[m]
          return (
            <label key={m}>
              <input type="radio" name="mood" checked={mood === m} onChange={() => onPick(m)} />
              <svg viewBox="0 0 48 48" aria-hidden="true">
                {rays && <path d={rays} stroke="url(#w-sun)" />}
                {sun && <circle cx={sun[0]} cy={sun[1]} r={sun[2]} fill="url(#w-sun)" />}
                {cloud && <path d={CLOUD} fill={`url(#w-${cloud})`} />}
                {drops && <path d={drops} stroke="#8fc4ff" />}
                {bolt && <path d={bolt} fill="#ffd98f" />}
              </svg>
              {MOOD_NAMES[m]}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
