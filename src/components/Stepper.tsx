interface Props {
  value: number
  min: number
  max: number
  noun: string
  onChange(value: number): void
}

export function Stepper({ value, min, max, noun, onChange }: Props) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`One ${noun} less`} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output>
        <span className="dots">{value}</span> {value === 1 ? noun : `${noun}es`}
      </output>
      <button type="button" aria-label={`One ${noun} more`} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  )
}
