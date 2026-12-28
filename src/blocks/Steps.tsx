import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { StepsShortcut } from '../components/StepsShortcut'
import { Icon } from '../components/Icon'
import { Block } from './Block'

const R = 50
const LENGTH = 2 * Math.PI * R
const MOST = 200_000
const words = (n: number) => n.toLocaleString('en-US')

interface Props {
  steps: number
  goal: number
  onChange(steps: number): void
  onGoal(goal: number): void
}

export function Steps({ steps, goal, onChange, onGoal }: Props) {
  const [draft, setDraft] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const last = useRef(0)
  const shown = draft ?? steps
  const share = Math.min(shown / goal, 1)
  const spot = share * 2 * Math.PI

  function follow(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const turn = Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) / (2 * Math.PI)
    let next = turn < 0 ? turn + 1 : turn
    // Going past the top stops there instead of starting over.
    if (last.current > 0.75 && next < 0.25) next = 1
    else if (last.current < 0.25 && next > 0.75) next = 0
    last.current = next
    setDraft(Math.round((next * goal) / 100) * 100)
  }
  function settle() {
    if (draft !== null && draft !== steps) onChange(draft)
    setDraft(null)
  }
  function onKeyDown(event: KeyboardEvent) {
    const by = { ArrowUp: 500, ArrowRight: 500, ArrowDown: -500, ArrowLeft: -500, PageUp: 2000, PageDown: -2000 }[event.key]
    if (!by) return
    event.preventDefault()
    onChange(Math.min(MOST, Math.max(0, steps + by)))
  }

  return (
    <Block id="steps">
      <div className="walk">
        <div
          className="walk-ring"
          role="slider"
          tabIndex={0}
          aria-label="Steps"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.min(shown, goal)}
          aria-valuetext={`${words(shown)} of ${words(goal)}`}
          onKeyDown={onKeyDown}
        >
          <svg
            viewBox="0 0 120 120"
            aria-hidden="true"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              last.current = share
              follow(e)
            }}
            onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
            onPointerUp={settle}
            onPointerCancel={() => setDraft(null)}
          >
            <circle className="track" cx="60" cy="60" r={R} />
            <circle className="fill" cx="60" cy="60" r={R} strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - share)} opacity={share ? 1 : 0} data-dragging={draft !== null} />
            <circle className="knob" cx={60 + R * Math.sin(spot)} cy={60 - R * Math.cos(spot)} r="6" />
          </svg>
          <p aria-hidden="true">
            <span className="dots">{words(shown)}</span>
            <small>{`of ${words(goal)}`}</small>
          </p>
        </div>
        <div className="stack">
          <p>{shown < goal ? <><b>{words(goal - shown)}</b> to go</> : 'You got there today'}</p>
          <button type="button" className="chip" disabled={steps >= MOST} onClick={() => onChange(steps + 1000)}>
            <Icon name="Plus" /> 1,000
          </button>
          <button type="button" className="chip" disabled={!steps} onClick={() => onChange(0)}>
            <Icon name="Undo" /> Reset
          </button>
          <button type="button" className="link" aria-expanded={editing} onClick={() => setEditing(!editing)}>
            Change goal
          </button>
        </div>
      </div>
      {editing ? (
        <label>
          Steps a day
          <input type="number" inputMode="numeric" min={500} max={100000} step={500} defaultValue={goal} onBlur={(e) => Number(e.target.value) >= 500 && onGoal(Math.min(100000, Number(e.target.value)))} />
        </label>
      ) : (
        <div className="row between">
          <p className="soft">Drag the ring or tap + 1,000</p>
          <button type="button" className="link" onClick={() => setConnecting(true)}>From my iPhone</button>
        </div>
      )}
      {connecting && <StepsShortcut onClose={() => setConnecting(false)} />}
    </Block>
  )
}
