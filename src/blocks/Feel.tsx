import { useState } from 'react'
import { WEATHER } from '../art'
import { MOODS, type Mood } from '../core/types'
import { MOOD_NAMES } from '../core/words'
import { Block } from './Block'
import { DayStrip } from './LastDays'

const LINES: Record<Mood, string> = {
  stormy: 'A lot is going on. Go gently today.',
  rainy: 'A low day still counts. Keep it soft.',
  cloudy: 'Neither here nor there, and that’s fine.',
  partly: 'Some light coming through.',
  sunny: 'Bright inside. Enjoy it.',
}

interface Props {
  mood: Mood | null
  minimum: boolean
  /** The last seven days, this one at the end. */
  days: { date: string; mood: Mood | null }[]
  onPick(mood: Mood): void
  onMinimum(): void
}

export function Feel({ mood, minimum, days, onPick, onMinimum }: Props) {
  const [help, setHelp] = useState(false)
  return (
    <Block
      id="feel"
      side={
        <button type="button" className="ask" aria-label="What is this for?" aria-expanded={help} onClick={() => setHelp(!help)}>
          ?
        </button>
      }
    >
      {help && <p className="notice">Pick the weather that looks like your day inside. The colours of the page follow it, and on rough days you can make the plan smaller.</p>}
      <fieldset className="moods">
        <legend className="hidden">How’s the weather inside?</legend>
        {MOODS.map((m) => (
          <label key={m}>
            <input type="radio" name="mood" aria-label={MOOD_NAMES[m]} checked={mood === m} onChange={() => onPick(m)} />
            <img src={WEATHER(m)} alt="" />
          </label>
        ))}
      </fieldset>
      {mood ? (
        <div>
          <p className="mood-name">{MOOD_NAMES[mood]}</p>
          <p className="soft">{LINES[mood]}</p>
        </div>
      ) : (
        <p className="soft">Tap the weather that fits.</p>
      )}
      <DayStrip
        label="Weather of the last seven days"
        days={days.map((d) => ({
          date: d.date,
          said: d.mood ? MOOD_NAMES[d.mood] : 'nothing noted',
          mark: d.mood ? <img src={WEATHER(d.mood)} alt="" /> : <i className="blank" />,
        }))}
      />
      {!minimum && (
        <div className="smaller-day">
          {mood === 'stormy' && <p>Keep three small things and what can’t move. The rest can wait.</p>}
          <button type="button" className={mood === 'stormy' ? 'primary' : 'link'} onClick={onMinimum}>
            Make it a minimum day
          </button>
        </div>
      )}
    </Block>
  )
}
