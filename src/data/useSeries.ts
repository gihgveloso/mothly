import { useCallback, useEffect, useState } from 'react'
import type { Series } from '../core/types'
import { loadSeries } from './calendar'

/** Everything that repeats, to know what a task belongs to. */
export function useSeries() {
  const [series, setSeries] = useState<Series[]>([])
  const reload = useCallback(() => {
    loadSeries().then(setSeries, () => {})
  }, [])
  useEffect(reload, [reload])
  return { series, reload }
}
