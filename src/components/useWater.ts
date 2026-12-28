import { useLayoutEffect, useRef } from 'react'

/** The surface at one moment, across the 100 units of the glass. `stir` goes from 0 (at rest) to about 1. */
export function surface(level: number, stir: number, swing: number, flow: number, back = 0): string {
  const points = []
  for (let x = 8; x <= 92; x += 4) {
    const tilt = stir * 7 * Math.sin(swing + back * 0.5) * ((x - 50) / 42)
    const roll = (1.3 + stir * 2.6) * Math.sin(x / 11 + flow + back * 2)
    const ripple = stir * 1.1 * Math.sin(x / 5 - flow * 1.7 + back)
    points.push(`${x} ${(level - back * 1.6 + tilt + roll + ripple).toFixed(2)}`)
  }
  return `M${points.join('L')}V104H8z`
}

/** Moves the water with a little inertia whenever the level changes, until it calms down. */
export function useWater(target: number) {
  const front = useRef<SVGPathElement>(null)
  const behind = useRef<SVGPathElement>(null)
  const water = useRef({ level: target, speed: 0, push: 0, stir: 0, swing: 0, flow: 0 })

  useLayoutEffect(() => {
    const w = water.current
    const draw = () => {
      front.current?.setAttribute('d', surface(w.level, w.stir, w.swing, w.flow))
      behind.current?.setAttribute('d', surface(w.level, w.stir, w.swing, w.flow, 1))
    }
    if (w.level === target || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(w, { level: target, speed: 0, push: 0, stir: 0 })
      return draw()
    }
    // Another tap adds to the movement already there.
    w.push = Math.min(1.2, w.push + 0.55 + Math.abs(target - w.level) / 40)
    let frame = 0
    let before = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.032, Math.max(0, (now - before) / 1000))
      before = now
      w.speed += ((target - w.level) * 26 - w.speed * 7.5) * dt
      w.level += w.speed * dt
      w.push *= Math.exp(-dt / 1.25)
      w.stir += (w.push - w.stir) * Math.min(1, dt * 7)
      w.swing += dt * 6.2
      w.flow += dt * 5 * Math.min(1, w.stir * 2.5)
      const calm = w.push < 0.004 && w.stir < 0.004 && Math.abs(target - w.level) < 0.02
      if (calm) Object.assign(w, { level: target, speed: 0, push: 0, stir: 0 })
      draw()
      if (!calm) frame = requestAnimationFrame(step)
    }
    draw()
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return { front, behind }
}
