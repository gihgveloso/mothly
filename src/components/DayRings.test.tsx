import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { day, task } from '../test/make'
import { DayRings } from './DayRings'

test('shows the plan, the water and the daily routines in words', () => {
  render(<DayRings state={day([task({ id: 'a', done: true }), task({ id: 'b', routineId: 'r' })], { waterGlasses: 10 })} waterGoal={8} />)
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Day plan1 of 2 done50%', 'Water10 of 8 glasses100%', 'Every day0 of 1 done0%',
  ])
})

test('leaves out what has nothing to count', () => {
  render(<DayRings state={day()} waterGoal={8} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})
