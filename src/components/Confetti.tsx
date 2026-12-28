const COLOURS = ['#f6a5bf', '#cbb4ff', '#7cbcff', '#f6e3b4', '#9be3bf', '#ffffff']

/** A short burst. The pieces are fixed, so nothing here is random between renders. */
export function Confetti() {
  return (
    <span className="confetti" aria-hidden="true">
      {Array.from({ length: 42 }, (_, i) => {
        const turn = (i * 137.5 * Math.PI) / 180
        const far = 50 + ((i * 53) % 110)
        return (
          <i
            key={i}
            style={{
              background: COLOURS[i % COLOURS.length],
              '--x': `${Math.cos(turn) * far * 1.5}px`,
              '--y': `${Math.sin(turn) * far - 40}px`,
              '--r': `${(i * 97) % 540}deg`,
              animationDelay: `${(i % 7) * 18}ms`,
            } as React.CSSProperties}
          />
        )
      })}
    </span>
  )
}
