import { WEATHER } from '../art'
import { MOODS, type Mood } from '../core/types'
import { MOOD_NAMES } from '../core/words'

export function MoodWeather({ mood, onPick }: { mood: Mood | null; onPick(mood: Mood): void }) {
  return (
    <fieldset className="card moods">
      <legend>How’s the weather inside?</legend>
      <div>
        {MOODS.map((m) => (
          <label key={m}>
            <input type="radio" name="mood" checked={mood === m} onChange={() => onPick(m)} />
            <img src={WEATHER(m)} alt="" />
            {MOOD_NAMES[m]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
