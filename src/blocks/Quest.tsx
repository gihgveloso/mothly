import { useState } from 'react'
import { art, hasArt } from '../art'
import { Confetti } from '../components/Confetti'
import { QUESTS, pick } from '../core/blocks'
import { Block } from './Block'

interface Props {
  date: string
  quest: number | null
  done: boolean
  onChange(edit: { quest?: number; questDone?: boolean }): void
}

export function Quest({ date, quest, done, onChange }: Props) {
  const [party, setParty] = useState(false)
  const now = (quest ?? pick(date, QUESTS.length)) % QUESTS.length
  return (
    <Block id="quest" side={<img className="lumi" src={art(hasArt('lumi-quest') ? 'lumi-quest' : 'mascote')} alt="" />}>
      <p className="quest-text">{QUESTS[now]}</p>
      {done ? (
        <div className="row between">
          <p className="soft">Done. That’s one for the stories.</p>
          <button type="button" className="link" onClick={() => onChange({ questDone: false })}>
            Undo
          </button>
          {party && <Confetti />}
        </div>
      ) : (
        <div className="row">
          <button
            type="button"
            className="primary small"
            onClick={() => {
              setParty(true)
              onChange({ quest: now, questDone: true })
            }}
          >
            I did it
          </button>
          <button type="button" className="secondary small" onClick={() => onChange({ quest: (now + 1) % QUESTS.length })}>
            Another one
          </button>
        </div>
      )}
    </Block>
  )
}
