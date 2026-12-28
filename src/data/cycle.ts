import type { Cycle } from '../core/blocks'
import { readLocal, removeLocal, writeLocal } from './storage'

/** Kept only on this device, one for each person who signs in here. It never goes to the database or the AI. */
const key = () => `cycle:${readLocal<string>('last-user') ?? ''}`

export const readCycle = () => readLocal<Cycle>(key())
export const writeCycle = (cycle: Cycle) => writeLocal(key(), cycle)
export const eraseCycle = () => removeLocal(key())
