import { readLocal, writeLocal } from './storage'

/** Kept on the device, one for each person who signs in here: whether the reminders are on, and if the names show. */
export interface Choice { on: boolean; names: boolean }
const key = () => `reminders:${readLocal<string>('last-user') ?? ''}`

export const readChoice = () => readLocal<Choice>(key())
export const writeChoice = (choice: Choice) => writeLocal(key(), choice)
export const remindersOn = () => readChoice()?.on ?? false
