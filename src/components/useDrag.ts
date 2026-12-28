import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import type { Item } from '../core/series'

export interface Spot {
  date: string
  time: string | null
}
export interface Dragging {
  item: Item
  to: Spot | null
  x: number
  y: number
}

const EDGE = 80
/** How long a finger holds before it lifts something. Less than that is a tap, and moving is scrolling. */
const HOLD = 380

interface Options {
  /** What is under the pointer. `grab` is how far below its top the thing was held. */
  locate(x: number, y: number, grab: number, item: Item): Spot | null
  onDrop(item: Item, to: Spot): void
  /** What scrolls when the pointer gets to its edges. */
  scroller?(): HTMLElement | null
}

/** Moves something on the calendar: with the mouse right away, with a finger after holding it. */
export function useDrag(options: Options) {
  const [dragging, setDragging] = useState<Dragging | null>(null)
  const latest = useRef(options)
  latest.current = options
  const stop = useRef<(() => void) | null>(null)
  const justDropped = useRef(false)
  useEffect(() => () => stop.current?.(), [])

  const start = useCallback((event: PointerEvent, item: Item) => {
    // A birthday is on its day.
    if (event.button !== 0 || item.series?.birthday || stop.current) return
    const { pointerId } = event
    const touch = event.pointerType !== 'mouse'
    const grab = event.clientY - event.currentTarget.getBoundingClientRect().top
    const from = { x: event.clientX, y: event.clientY }
    let at = from
    let to: Spot | null = null
    let active = false
    let frame = 0

    const update = () => {
      to = latest.current.locate(at.x, at.y, grab, item)
      setDragging({ item, to, ...at })
    }
    const step = () => {
      const box = latest.current.scroller?.()
      const [top, bottom] = box ? [box.getBoundingClientRect().top + 90, box.getBoundingClientRect().bottom] : [0, window.innerHeight - 90]
      const by = at.y < top + EDGE ? at.y - top - EDGE : at.y > bottom - EDGE ? at.y - bottom + EDGE : 0
      if (by) {
        ;(box ?? window).scrollBy?.(0, Math.max(-14, Math.min(14, by / 5)))
        update()
      }
      frame = requestAnimationFrame(step)
    }
    const lift = () => {
      active = true
      navigator.vibrate?.(10)
      update()
      frame = requestAnimationFrame(step)
    }
    const timer = touch ? setTimeout(lift, HOLD) : undefined

    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      at = { x: e.clientX, y: e.clientY }
      if (active) return update()
      const far = Math.hypot(at.x - from.x, at.y - from.y)
      if (touch ? far > 8 : far > 5) {
        if (touch) end()
        else lift()
      }
    }
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      const target = active ? to : null
      const { date, time } = item.task
      if (active) {
        // The click that comes along is not a tap.
        justDropped.current = true
        setTimeout(() => (justDropped.current = false), 60)
      }
      end()
      if (target && (target.date !== date || target.time !== time)) latest.current.onDrop(item, target)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && end()
    const cancel = (e: globalThis.PointerEvent) => e.pointerId === pointerId && end()
    // Once lifted, the finger moves the thing and no longer the page.
    const hold = (e: TouchEvent) => active && e.cancelable && e.preventDefault()
    const menu = (e: Event) => touch && e.preventDefault()

    function end() {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('touchmove', hold)
      window.removeEventListener('contextmenu', menu)
      stop.current = null
      setDragging(null)
    }
    stop.current = end
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    window.addEventListener('touchmove', hold, { passive: false })
    window.addEventListener('contextmenu', menu)
  }, [])

  const onClickCapture = useCallback((event: MouseEvent) => {
    if (!justDropped.current) return
    justDropped.current = false
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return { dragging, start, onClickCapture }
}
