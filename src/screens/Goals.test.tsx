import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { applyChanges } from '../core/apply'
import type { Change, DayState } from '../core/types'
import { DataError } from '../data/errors'
import { DAY, at, day, goal, task } from '../test/make'

const data = vi.hoisted(() => ({ loadDay: vi.fn(), saveChanges: vi.fn() }))
vi.mock('../data/day', () => data)
vi.mock('../data/calendar', () => ({}))
const own = vi.hoisted(() => ({ loadGoals: vi.fn(), saveGoal: vi.fn(), removeGoal: vi.fn(), countSteps: vi.fn() }))
vi.mock('../data/blocks', () => own)
vi.mock('../data/useNow', () => ({ useNow: () => at('13:00') }))
import { Goals } from './Goals'

let saved: DayState
const run = goal({ step: 'Calçar o tênis', why: 'Me sentir forte', ifText: 'chover', thenText: 'ando em casa' })

beforeEach(() => {
  localStorage.clear()
  saved = day()
  data.loadDay.mockImplementation(async () => saved)
  data.saveChanges.mockReset().mockImplementation(async (changes: Change[]) => {
    saved = applyChanges(saved, changes)
    return 0
  })
  own.loadGoals.mockReset().mockResolvedValue([run, goal({ id: 'past', title: 'Learn to swim', year: 2026, doneOn: '2026-11-02' })])
  own.saveGoal.mockReset().mockResolvedValue(undefined)
  own.removeGoal.mockReset().mockResolvedValue(undefined)
  own.countSteps.mockReset().mockResolvedValue(4)
})
async function open() {
  render(<Goals />)
  await screen.findByRole('article', { name: 'Run 10k' })
  return userEvent.setup()
}
const card = () => within(screen.getByRole('article', { name: 'Run 10k' }))

test('in December it opens on the next year, with why, the plan and the steps', async () => {
  await open()
  expect(screen.getByRole('heading', { name: 'Goals for 2027' })).toBeInTheDocument()
  expect(card().getByText('Why: Me sentir forte')).toBeInTheDocument()
  expect(card().getByText(/chover/)).toHaveTextContent('If chover, then ando em casa')
  expect(await card().findByText('4 steps taken')).toBeInTheDocument()
})

test('Put it in my day adds the step once a day, ticking it counts, and Undo takes it back', async () => {
  const user = await open()
  await user.click(card().getByRole('button', { name: 'Put it in my day' }))
  await waitFor(() => expect(saved.tasks).toHaveLength(1))
  expect(saved.tasks[0]).toMatchObject({ title: 'Calçar o tênis', goalId: 'g', date: DAY, done: false })
  expect(card().queryByRole('button', { name: 'Put it in my day' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.tasks).toHaveLength(0))
  await user.click(card().getByRole('button', { name: 'Put it in my day' }))
  await user.click(await card().findByRole('checkbox', { name: /Calçar o tênis/ }))
  expect(await card().findByText('5 steps taken')).toBeInTheDocument()
})

test('a step already in the day is not added again', async () => {
  saved = day([task({ id: 's', title: 'Calçar o tênis', goalId: 'g', done: true })])
  await open()
  expect(await card().findByRole('checkbox', { name: /Calçar o tênis/ })).toBeChecked()
  expect(card().queryByRole('button', { name: 'Put it in my day' })).toBeNull()
})

test('a reached goal stays in its year', async () => {
  const user = await open()
  await user.click(card().getByRole('button', { name: 'Edit Run 10k' }))
  await user.click(screen.getByRole('button', { name: 'I got there' }))
  expect(await card().findByText('Reached on 28 December')).toBeInTheDocument()
  expect(own.saveGoal).toHaveBeenCalledWith({ ...run, doneOn: DAY })
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(own.saveGoal).toHaveBeenLastCalledWith(run))
  await user.click(screen.getByRole('button', { name: '2026' }))
  expect(within(screen.getByRole('article', { name: 'Learn to swim' })).getByText('Reached on 2 November')).toBeInTheDocument()
})

test('a new goal belongs to the year on screen, and deleting one asks first', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'New goal' }))
  await user.type(screen.getByLabelText('What I want'), 'Falar francês')
  await user.click(screen.getByRole('button', { name: 'Add goal' }))
  expect(await screen.findByRole('article', { name: 'Falar francês' })).toBeInTheDocument()
  expect(own.saveGoal.mock.lastCall![0]).toMatchObject({ title: 'Falar francês', year: 2027, step: '', doneOn: null })
  await user.click(card().getByRole('button', { name: 'Edit Run 10k' }))
  await user.click(screen.getByRole('button', { name: 'Delete goal' }))
  expect(own.removeGoal).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Delete it' }))
  await waitFor(() => expect(own.removeGoal).toHaveBeenCalledWith('g'))
  expect(screen.queryByRole('article', { name: 'Run 10k' })).toBeNull()
})

test('without connection it says so', async () => {
  own.loadGoals.mockRejectedValue(new DataError('offline', 'x'))
  render(<Goals />)
  expect(await screen.findByText(/need a connection/)).toBeInTheDocument()
})
