import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { applyChanges } from '../core/apply'
import type { Change, DayState } from '../core/types'
import { DataError } from '../data/errors'
import { DAY, NEXT, at, day, task } from '../test/make'

const data = vi.hoisted(() => ({ loadDay: vi.fn(), saveChanges: vi.fn() }))
vi.mock('../data/day', () => data)
vi.mock('../data/inbox', () => ({ loadInbox: async () => [] }))
vi.mock('../data/interpret', () => ({}))
vi.mock('../data/useNow', () => ({ useNow: () => at('13:00') }))
import { Today } from './Today'

const profile = { focus: [], dayStart: '07:00', waterGoal: 8 }
let saved: DayState

beforeEach(() => {
  localStorage.clear()
  saved = day([
    task({ id: 'meds', title: 'Remédios', time: '08:00', done: true, kind: 'fixed' }),
    task({ id: 'gym', title: 'Gym', time: '15:00' }),
    task({ id: 'read', title: 'Read', time: '20:00' }),
  ])
  data.loadDay.mockImplementation(async () => saved)
  data.saveChanges.mockReset().mockImplementation(async (changes: Change[]) => {
    saved = applyChanges(saved, changes)
    return 0
  })
})

async function open() {
  render(<Today profile={profile} />)
  await screen.findByText('Gym')
  return userEvent.setup()
}

test('groups the day and marks Next', async () => {
  await open()
  expect(within(screen.getByRole('list', { name: 'Morning' })).getByText('Remédios')).toBeInTheDocument()
  const gym = within(screen.getByRole('list', { name: 'Afternoon' })).getByRole('listitem')
  expect(gym).toHaveTextContent('Next')
  expect(within(screen.getByRole('list', { name: 'Evening' })).getByRole('listitem')).not.toHaveTextContent('Next')
})

test('ticks and unticks a task', async () => {
  const user = await open()
  await user.click(screen.getByRole('checkbox', { name: 'Gym' }))
  expect(screen.getByRole('checkbox', { name: 'Gym' })).toBeChecked()
  await user.click(screen.getByRole('checkbox', { name: 'Remédios' }))
  expect(screen.getByRole('checkbox', { name: 'Remédios' })).not.toBeChecked()
  await waitFor(() => expect(saved.tasks.map((t) => t.done)).toEqual([false, true, false]))
})

test('tap glass adds 1, and one can be taken back', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add a glass of water' }))
  await user.click(screen.getByRole('button', { name: 'Add a glass of water' }))
  await user.click(screen.getByRole('button', { name: 'Take a glass back' }))
  expect(screen.getByRole('region', { name: 'Water' })).toHaveTextContent('1 of 8 glasses')
  await waitFor(() => expect(saved.log.waterGlasses).toBe(1))
})

test('sleep dial works with keyboard', async () => {
  const user = await open()
  const dial = screen.getByRole('slider', { name: 'Sleep' })
  expect(dial).toHaveAttribute('aria-valuetext', 'Not logged')
  dial.focus()
  await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
  expect(dial).toHaveAttribute('aria-valuetext', '7 h 30 min')
  await waitFor(() => expect(saved.log.sleepMin).toBe(450))
  await user.click(screen.getByRole('button', { name: 'Clear sleep' }))
  await waitFor(() => expect(saved.log.sleepMin).toBeNull())
})

test('mood stormy offers minimum day', async () => {
  const user = await open()
  expect(screen.queryByText(/three small things/)).toBeNull()
  await user.click(screen.getByRole('radio', { name: 'Stormy' }))
  const offer = screen.getByRole('region', { name: 'Rough weather' })
  await user.click(within(offer).getByRole('button', { name: 'Make it a minimum day' }))
  await waitFor(() => expect(saved.log).toMatchObject({ mood: 'stormy', minimum: true }))
  expect(screen.queryByRole('region', { name: 'Rough weather' })).toBeNull()
})

test('Shift asks 15/30/60, says what moved and can be undone', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Shift' }))
  const options = within(screen.getByRole('group', { name: 'How late are you running?' })).getAllByRole('button')
  expect(options.map((b) => b.textContent)).toEqual(['15 min', '30 min', '1 hour'])
  await user.click(options[1])
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['08:00', '15:30', '20:30']))
  expect(await screen.findByText('2 things moved')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['08:00', '15:00', '20:00']))
})

test('creates a task', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add a task' }))
  const sheet = screen.getByRole('dialog', { name: 'New task' })
  await user.type(within(sheet).getByLabelText('What'), 'Call mum')
  fireEvent.change(within(sheet).getByLabelText('Time'), { target: { value: '19:00' } })
  await user.click(within(sheet).getByRole('button', { name: 'Add task' }))
  expect(await screen.findByRole('checkbox', { name: 'Call mum' })).toBeInTheDocument()
  expect(saved.tasks[3]).toMatchObject({ title: 'Call mum', time: '19:00', date: DAY, kind: 'flexible' })
})

test('edits a task to another day, and deletes one with undo', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Edit Gym' }))
  let sheet = screen.getByRole('dialog', { name: 'Edit task' })
  fireEvent.change(within(sheet).getByLabelText('Day'), { target: { value: NEXT } })
  await user.click(within(sheet).getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.queryByText('Gym')).toBeNull())
  expect(data.saveChanges.mock.calls[0][0][0].after).toMatchObject({ date: NEXT, time: '15:00' })

  await user.click(screen.getByRole('button', { name: 'Edit Read' }))
  sheet = screen.getByRole('dialog', { name: 'Edit task' })
  await user.click(within(sheet).getByRole('button', { name: 'Delete task' }))
  await waitFor(() => expect(screen.queryByText('Read')).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByText('Read')).toBeInTheDocument()
})

test('a change that was not saved is taken back and explained', async () => {
  const user = await open()
  data.saveChanges.mockRejectedValue(new DataError('other', 'x'))
  await user.click(screen.getByRole('checkbox', { name: 'Gym' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This wasn’t saved.')
  expect(screen.getByRole('checkbox', { name: 'Gym' })).not.toBeChecked()
})

test('offline says which day is on screen', async () => {
  localStorage.setItem('last-day', JSON.stringify(saved))
  data.loadDay.mockRejectedValue(new DataError('offline', 'x'))
  await open()
  expect(screen.getByText('You’re offline. This is Monday as last loaded, and changes won’t be saved.')).toBeInTheDocument()
})
