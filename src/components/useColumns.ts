import { useEffect, useState } from 'react'

const WIDE = ['(min-width: 1500px)', '(min-width: 960px)']
const read = () => {
  if (!window.matchMedia) return 1
  const i = WIDE.findIndex((q) => window.matchMedia(q).matches)
  return i < 0 ? 1 : 3 - i
}

/** How many columns of blocks fit in the window: one on a phone, up to three. */
export function useColumns(): number {
  const [columns, setColumns] = useState(read)
  useEffect(() => {
    if (!window.matchMedia) return
    const change = () => setColumns(read())
    const queries = WIDE.map((q) => window.matchMedia(q))
    queries.forEach((q) => q.addEventListener?.('change', change))
    return () => queries.forEach((q) => q.removeEventListener?.('change', change))
  }, [])
  return columns
}
