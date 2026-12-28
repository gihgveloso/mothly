import { useState } from 'react'
import { BLOCK_ART } from '../art'
import { Icon } from '../components/Icon'
import { SIGNS, STARS, glyph, pick, type Sign } from '../core/blocks'
import { Block } from './Block'

export function Stars({ date, sign, onSign }: { date: string; sign: Sign | null; onSign(sign: Sign): void }) {
  const [open, setOpen] = useState(false)
  const [choosing, setChoosing] = useState(false)
  if (!sign || choosing) {
    return (
      <Block id="stars">
        <label>
          Your sign
          <select
            value={sign ?? ''}
            onChange={(e) => {
              onSign(e.target.value as Sign)
              setChoosing(false)
            }}
          >
            {!sign && <option value="">Choose one</option>}
            {SIGNS.map((s) => (
              <option key={s} value={s}>{`${glyph(s)} ${s}`}</option>
            ))}
          </select>
        </label>
        <p className="soft">A little line for each day, just for fun.</p>
      </Block>
    )
  }
  const today = STARS[pick(`${date}${sign}`, STARS.length)]
  return (
    <Block
      id="stars"
      side={
        <span className="crystal" style={BLOCK_ART('stars') ? { backgroundImage: `url(${BLOCK_ART('stars')})` } : undefined} aria-hidden="true">
          {glyph(sign)}
        </span>
      }
    >
      <p className="quest-text">{today.title}</p>
      {open && <p className="soft">{today.more}</p>}
      <div className="row between">
        <button type="button" className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>
          <b>{sign}</b> {open ? 'Close' : 'Read today'} <Icon name="Next" />
        </button>
        <button type="button" className="link" onClick={() => setChoosing(true)}>
          Change sign
        </button>
      </div>
    </Block>
  )
}
