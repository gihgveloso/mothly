import { expect, test } from 'vitest'
import { routine } from '../test/make'
import { DEFAULTS, readSettings } from './blocks'
import { atMeals } from './meals'

const meals = DEFAULTS.meals
const lunch = routine({ id: 'l', time: '12:30', anchor: 'lunch' })
const bed = routine({ id: 'b', time: '22:30', anchor: 'bed' })
const own = routine({ id: 'o', time: '12:30' })

test('lunch at 13:00 moves what goes with lunch', () => {
  expect(atMeals([lunch, bed, own], { ...meals, lunch: '13:00' })).toEqual([{ ...lunch, time: '13:00' }])
})

test('a routine with its own time stays', () => {
  expect(atMeals([own], { ...meals, lunch: '13:00', bed: '23:30' })).toEqual([])
})

test('settings saved before the meals, or with a broken time, get the usual ones', () => {
  expect(readSettings({ name: 'Gi' }).meals).toEqual(meals)
  expect(readSettings({ meals: { lunch: '13:15', dinner: '25:00', bed: 7 } }).meals).toEqual({ ...meals, lunch: '13:15' })
})
