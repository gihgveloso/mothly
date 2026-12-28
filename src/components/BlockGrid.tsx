import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { BLOCKS, spansFor, swapped, type BlockId } from '../core/blocks'
import { Icon } from './Icon'

const EDGE = 90
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

interface Props {
  ids: BlockId[]
  columns: number
  arranging: boolean
  render(id: BlockId): ReactNode
  /** Two blocks traded places. */
  onSwap(a: BlockId, b: BlockId): void
  onHide(id: BlockId): void
}

/** The blocks in rows of equal height. While arranging, they can be dragged onto each other to trade places. */
export function BlockGrid({ ids, columns, arranging, render, onSwap, onHide }: Props) {
  const grid = useRef<HTMLDivElement>(null)
  const cells = useRef(new Map<BlockId, HTMLDivElement>())
  const places = useRef(new Map<BlockId, { x: number; y: number }>())
  /** Where the pointer is on the window, and where on the block it grabbed. */
  const drag = useRef<{ id: BlockId; x: number; y: number; dx: number; dy: number; frame: number } | null>(null)
  const [lifted, setLifted] = useState<BlockId | null>(null)
  /** The block that gives its place while the other is still in the air. */
  const [over, setOver] = useState<BlockId | null>(null)
  const shown = lifted && over ? swapped(ids, lifted, over) : ids
  const spans = spansFor(shown.length, columns)

  function follow() {
    const d = drag.current
    const cell = d && cells.current.get(d.id)
    if (!d || !cell || !grid.current) return
    const box = grid.current.getBoundingClientRect()
    cell.style.transform = `translate(${d.x - box.left - d.dx - cell.offsetLeft}px, ${d.y - box.top - d.dy - cell.offsetTop}px)`
  }

  // Blocks slide from where they were to where they are now.
  useLayoutEffect(() => {
    for (const [id, cell] of cells.current) {
      const before = places.current.get(id)
      const now = { x: cell.offsetLeft, y: cell.offsetTop }
      places.current.set(id, now)
      const moved = before && (before.x !== now.x || before.y !== now.y)
      if (arranging && moved && drag.current?.id !== id && !calm()) {
        cell.animate?.([{ transform: `translate(${before.x - now.x}px, ${before.y - now.y}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' })
      }
    }
    follow()
  })

  function look() {
    const d = drag.current
    if (!d || !grid.current) return
    const box = grid.current.getBoundingClientRect()
    const [x, y] = [d.x - box.left, d.y - box.top]
    for (const [id, cell] of cells.current) {
      const inside = x > cell.offsetLeft && x < cell.offsetLeft + cell.offsetWidth && y > cell.offsetTop && y < cell.offsetTop + cell.offsetHeight
      // Over its own new place nothing changes; over another block, that one trades with it instead.
      if (inside && id !== d.id) return setOver(id)
    }
  }

  function start(id: BlockId, event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || (event.target as Element).closest('[data-hide]')) return
    // A finger on the block scrolls the page; on the handle, it drags.
    if (event.pointerType === 'touch' && !(event.target as Element).closest('.grip')) return
    const cell = cells.current.get(id)!
    const box = cell.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    const step = () => {
      const d = drag.current
      if (!d) return
      const by = d.y < EDGE ? d.y - EDGE : d.y > window.innerHeight - EDGE ? d.y - window.innerHeight + EDGE : 0
      if (by) {
        window.scrollBy(0, by / 5)
        look()
        follow()
      }
      d.frame = requestAnimationFrame(step)
    }
    drag.current = { id, x: event.clientX, y: event.clientY, dx: event.clientX - box.left, dy: event.clientY - box.top, frame: requestAnimationFrame(step) }
    setLifted(id)
  }
  function move(event: PointerEvent) {
    if (!drag.current) return
    Object.assign(drag.current, { x: event.clientX, y: event.clientY })
    look()
    follow()
  }
  function drop(keep: boolean) {
    const d = drag.current
    if (!d) return
    cancelAnimationFrame(d.frame)
    const cell = cells.current.get(d.id)
    const from = cell?.style.transform
    if (cell) cell.style.transform = ''
    if (from && !calm()) cell?.animate?.([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'ease-out' })
    drag.current = null
    if (keep && over) onSwap(d.id, over)
    setLifted(null)
    setOver(null)
  }
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame ?? 0), [])

  function onKeyDown(id: BlockId, event: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[event.key]
    if (!by) return
    event.preventDefault()
    const other = ids[ids.indexOf(id) + by]
    if (other) onSwap(id, other)
  }

  return (
    <div ref={grid} className="blocks" data-arranging={arranging}>
      {shown.map((id, i) => (
        <div
          key={id}
          ref={(el) => {
            if (el) cells.current.set(id, el)
            else {
              cells.current.delete(id)
              places.current.delete(id)
            }
          }}
          className="cell"
          data-lifted={lifted === id}
          style={{ gridColumn: `span ${spans[i]}` }}
        >
          <div inert={arranging}>{render(id)}</div>
          {arranging && (
            <div className="cover" onPointerDown={(e) => start(id, e)} onPointerMove={move} onPointerUp={() => drop(true)} onPointerCancel={() => drop(false)}>
              <button type="button" className="chip grip" aria-label={`Move ${BLOCKS[id]}. Use the arrow keys, or drag it onto another block`} onKeyDown={(e) => onKeyDown(id, e)}>
                <Icon name="Grip" />
                {BLOCKS[id]}
              </button>
              <button type="button" className="round tiny" data-hide aria-label={`Hide ${BLOCKS[id]}`} onClick={() => onHide(id)}>
                <Icon name="Close" />
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
