import { useState } from 'react'
import { GLASS } from '../art'
import { Icon } from '../components/Icon'
import { Stepper } from '../components/Stepper'
import { useWater } from '../components/useWater'
import { level } from '../core/blocks'
import { Badge, Block } from './Block'
import { Bars } from './LastDays'

const GLASS_L = 0.25
const litres = (glasses: number) => String(Math.round(glasses * GLASS_L * 100) / 100)

interface Props {
  glasses: number
  goal: number
  /** The last seven days, this one at the end. */
  days: { date: string; amount: number }[]
  onAdd(glasses: number): void
  onGoal(goal: number): void
}

export function Water({ glasses, goal, days, onAdd, onGoal }: Props) {
  const { front, behind } = useWater(86 - 70 * Math.min(glasses / goal, 1))
  /** What was added from here, so Undo takes back the same amount. */
  const [added, setAdded] = useState<number[]>([])
  const [open, setOpen] = useState<'goal' | 'help' | null>(null)
  const [badge, left] = [level(days.map((d) => d.amount).filter((n) => n > 0), goal), goal - glasses]

  function add(n: number) {
    setAdded([...added, n])
    onAdd(n)
  }
  function undo() {
    onAdd(-Math.min(glasses, added.at(-1) ?? 1))
    setAdded(added.slice(0, -1))
  }

  return (
    <Block id="water" side={badge && <Badge>{badge}</Badge>}>
      <div className="drink">
        <button type="button" className="glass" aria-label="Add a glass of water" onClick={() => add(1)}>
          <img src={GLASS} alt="" />
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <clipPath id="glass-shape">
              <path d="M15 6h70l-8.500 74q-.5 4-4.500 4H28q-4 0-4.500-4z" />
            </clipPath>
            <g clipPath="url(#glass-shape)">
              <path ref={behind} className="wave back" />
              <path ref={front} className="wave" />
            </g>
          </svg>
          <img src={GLASS} alt="" className="shine" />
        </button>
        <div className="drink-info">
          <p>
            <span className="dots">{glasses}</span>
            {` of ${goal} ${goal === 1 ? 'glass' : 'glasses'}`}
          </p>
          <p className="soft">{`${litres(glasses)} of ${litres(goal)} L`}</p>
          <div className="segments" aria-hidden="true">
            {Array.from({ length: goal }, (_, i) => (
              <i key={i} data-on={i < glasses} />
            ))}
          </div>
          <div className="row">
            <button type="button" className="link" aria-expanded={open === 'goal'} onClick={() => setOpen(open === 'goal' ? null : 'goal')}>
              {`Goal: ${goal} ${goal === 1 ? 'glass' : 'glasses'}, ${litres(goal)} L`}
            </button>
            <button type="button" className="ask" aria-label="How much is a glass?" aria-expanded={open === 'help'} onClick={() => setOpen(open === 'help' ? null : 'help')}>
              ?
            </button>
          </div>
          <p className="soft">{left > 0 ? `${left} more and you’re there.` : 'You got there today.'}</p>
        </div>
      </div>
      {open === 'goal' && <Stepper value={goal} min={1} max={30} noun="glass" onChange={onGoal} />}
      {open === 'help' && <p className="notice">A glass here is 250 ml and a bottle is 500 ml. Pick the goal that suits you, it’s yours to change.</p>}
      <Bars label="Water in the last seven days" unit="glass" many="glasses" goal={goal} days={days} />
      <div className="row pour">
        <button type="button" className="chip" aria-label="One more glass" onClick={() => add(1)}>
          <Icon name="Plus" /> glass
        </button>
        <button type="button" className="chip" aria-label="Add a 500 ml bottle, two glasses" onClick={() => add(2)}>
          <Icon name="Plus" /> bottle <small>0.5 L</small>
        </button>
        <button type="button" className="chip" aria-label="Undo the last water" disabled={glasses === 0} onClick={undo}>
          <Icon name="Undo" /> Undo
        </button>
      </div>
    </Block>
  )
}
