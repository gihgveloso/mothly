import { useState } from 'react'
import { BlockIcon } from '../blocks/Block'
import { BLOCKS, DEFAULTS, type BlockId, type Settings } from '../core/blocks'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

export function CustomizeSheet({ settings, onChange, onClose }: { settings: Settings; onChange(edit: Partial<Settings>): void; onClose(): void }) {
  const { order, hidden, rings } = settings
  const [ordering, setOrdering] = useState(false)
  function move(id: BlockId, by: number) {
    const next = [...order]
    const from = next.indexOf(id)
    next.splice(from, 1)
    next.splice(from + by, 0, id)
    onChange({ order: next })
  }
  return (
    <Sheet title="Your page" onClose={onClose}>
      <p className="soft">{ordering ? 'The first ones come first on Today.' : 'What you hide keeps everything you logged.'}</p>
      {!ordering && (
        <label>
          What should I call you?
          <input maxLength={40} defaultValue={settings.name} onBlur={(e) => e.target.value.trim() !== settings.name && onChange({ name: e.target.value.trim() })} />
        </label>
      )}
      <div className="row between">
        <h3>Blocks</h3>
        <button type="button" className="secondary small" onClick={() => setOrdering(!ordering)}>
          <Icon name={ordering ? 'Check' : 'Move'} />
          {ordering ? 'Order is good' : 'Change the order'}
        </button>
      </div>
      <ul className="customize">
        {!ordering && (
          <li>
            <label>
              <span className="block-icon"><Icon name="Rings" /></span>
              Day rings
              <input type="checkbox" role="switch" checked={rings} onChange={() => onChange({ rings: !rings })} />
            </label>
          </li>
        )}
        {order.map((id, i) => (
          <li key={id}>
            {ordering ? (
              <>
                <BlockIcon id={id} />
                <span>{BLOCKS[id]}</span>
                <button type="button" className="round tiny" aria-label={`Move ${BLOCKS[id]} up`} disabled={i === 0} onClick={() => move(id, -1)}>
                  <Icon name="Up" />
                </button>
                <button type="button" className="round tiny" aria-label={`Move ${BLOCKS[id]} down`} disabled={i === order.length - 1} onClick={() => move(id, 1)}>
                  <Icon name="Down" />
                </button>
              </>
            ) : (
              <label>
                <BlockIcon id={id} />
                {BLOCKS[id]}
                <input
                  type="checkbox"
                  role="switch"
                  checked={!hidden.includes(id)}
                  onChange={(e) => onChange({ hidden: e.target.checked ? hidden.filter((h) => h !== id) : [...hidden, id] })}
                />
              </label>
            )}
          </li>
        ))}
      </ul>
      {ordering && (
        <button type="button" className="link" disabled={order.join() === DEFAULTS.order.join()} onClick={() => onChange({ order: DEFAULTS.order })}>
          Go back to the suggested order
        </button>
      )}
      <button type="button" className="primary" onClick={onClose}>
        Done
      </button>
    </Sheet>
  )
}
