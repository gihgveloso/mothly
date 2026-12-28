import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { DEFAULTS } from '../core/blocks'
import { DAY } from '../test/make'

const data = vi.hoisted(() => ({
  loadRoutines: vi.fn(), saveRoutines: vi.fn(), saveProfile: vi.fn(), saveChanges: vi.fn(), signOut: vi.fn(),
}))
vi.mock('../data/day', () => data)
const own = vi.hoisted(() => ({ loadSettings: vi.fn(), saveSettings: vi.fn() }))
vi.mock('../data/blocks', () => own)
const push = vi.hoisted(() => ({ readiness: () => 'missing', turnOff: vi.fn(async () => {}) }))
vi.mock('../data/push', () => push)
vi.mock('../data/supabase', () => ({ supabase: { auth: { signOut: data.signOut } } }))
import { Me } from './Me'

const profile = { focus: ['health'], dayStart: '07:00', waterGoal: 8 }
const usual = { kind: 'flexible', weekdays: [1, 2, 3, 4, 5, 6, 7], anchor: null, remindMin: null }
const meds = { ...usual, id: 'r1', title: 'Remédios', time: '08:00', durationMin: 5 }
const read = { ...usual, id: 'r2', title: 'Ler', time: null, durationMin: 20 }
const iron = { ...usual, id: 'r3', title: 'Ferro', time: '12:30', durationMin: 5, anchor: 'lunch' }
const show = (onProfile = vi.fn()) => render(<Me profile={profile} onProfile={onProfile} today={DAY} />)

beforeEach(() => {
  localStorage.clear()
  data.loadRoutines.mockResolvedValue([meds, read])
  data.saveRoutines.mockReset().mockResolvedValue(undefined)
  data.saveProfile.mockReset().mockResolvedValue(undefined)
  data.saveChanges.mockReset().mockResolvedValue(0)
  own.loadSettings.mockReset().mockResolvedValue({ ...DEFAULTS, name: 'Gi' })
  own.saveSettings.mockReset().mockResolvedValue(undefined)
  data.signOut.mockReset().mockResolvedValue({ error: null })
})

test('each routine opens on its own, and what changes is saved right there', async () => {
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: /Remédios/ }))
  const sheet = within(screen.getByRole('dialog', { name: 'Edit routine' }))
  await user.clear(sheet.getByLabelText('Name'))
  await user.type(sheet.getByLabelText('Name'), 'Remédio da manhã')
  await user.click(sheet.getByRole('radio', { name: '10 min' }))
  await user.click(sheet.getByRole('switch', { name: /Never move or skip/ }))
  await user.click(sheet.getByRole('button', { name: 'Save' }))
  expect(data.saveRoutines).toHaveBeenCalledWith([{ ...meds, title: 'Remédio da manhã', durationMin: 10, kind: 'fixed' }], [])
  expect(await screen.findByRole('button', { name: /Remédio da manhã/ })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull()
  // It was already in today's list.
  expect(data.saveChanges).not.toHaveBeenCalled()
})

test('a new routine joins today, with a time only if it needs one', async () => {
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: 'Add a routine' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New routine' }))
  expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(sheet.queryByLabelText('Time')).toBeNull()
  await user.type(sheet.getByLabelText('Name'), 'Vitamina D')
  await user.click(sheet.getByRole('radio', { name: 'At a time' }))
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '09:30' } })
  await user.click(sheet.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(data.saveChanges).toHaveBeenCalled())
  const [saved] = data.saveRoutines.mock.calls[0][0]
  expect(saved).toMatchObject({ title: 'Vitamina D', time: '09:30' })
  expect(data.saveChanges).toHaveBeenCalledWith([
    { table: 'tasks', before: null, after: expect.objectContaining({ title: 'Vitamina D', date: DAY, routineId: saved.id }) },
  ])
})

test('a routine can have its own days, and only joins today on one of them', async () => {
  const user = userEvent.setup()
  show()
  expect(await screen.findByRole('heading', { name: 'Routines' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Add a routine' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New routine' }))
  await user.type(sheet.getByLabelText('Name'), 'Francês')
  await user.click(sheet.getByRole('button', { name: 'Weekdays' }))
  expect(sheet.getByRole('checkbox', { name: 'Saturday' })).not.toBeChecked()
  for (const d of ['Monday', 'Wednesday']) await user.click(sheet.getByRole('checkbox', { name: d }))
  await user.click(sheet.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(data.saveRoutines.mock.calls[0][0]).toMatchObject([{ title: 'Francês', weekdays: [2, 4, 5] }]))
  expect(await screen.findByText('Added. It starts on Tuesday')).toBeInTheDocument()
  expect(data.saveChanges).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /Francês/ })).toHaveTextContent('Tue, Thu and Fri')
})

test('removes a routine, and one that was not saved stays open with what was typed', async () => {
  const user = userEvent.setup()
  show()
  await user.click(await screen.findByRole('button', { name: /Ler/ }))
  data.saveRoutines.mockRejectedValueOnce(new Error('boom'))
  await user.type(screen.getByLabelText('Name'), ' 20 páginas')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('Name')).toHaveValue('Ler 20 páginas')

  await user.click(screen.getByRole('button', { name: 'Remove routine' }))
  expect(data.saveRoutines).toHaveBeenLastCalledWith([], ['r2'])
  await waitFor(() => expect(screen.queryByRole('button', { name: /Ler/ })).toBeNull())
})

test('changes the theme', async () => {
  show()
  await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('changes the water goal, and goes back if it was not saved', async () => {
  const onProfile = vi.fn()
  show(onProfile)
  await userEvent.click(screen.getByRole('button', { name: 'One glass less' }))
  expect(data.saveProfile).toHaveBeenCalledWith({ ...profile, waterGoal: 7 })
  await waitFor(() => expect(onProfile).toHaveBeenLastCalledWith({ ...profile, waterGoal: 7 }))

  data.saveProfile.mockRejectedValue(new Error('boom'))
  await userEvent.click(screen.getByRole('button', { name: 'One glass more' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(onProfile).toHaveBeenLastCalledWith(profile)
})

test('signing out erases the saved day', async () => {
  localStorage.setItem('last-day', '{}')
  localStorage.setItem('profile', '{}')
  show()
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  expect(data.signOut).toHaveBeenCalledWith({ scope: 'local' })
  // The reminders of whoever left don't stay behind.
  expect(push.turnOff).toHaveBeenCalled()
  expect(localStorage.getItem('last-day')).toBeNull()
  expect(localStorage.getItem('profile')).toBeNull()
})

test('a routine can go with a meal, and takes its time', async () => {
  const user = userEvent.setup()
  own.loadSettings.mockResolvedValue({ ...DEFAULTS, meals: { ...DEFAULTS.meals, lunch: '13:00' } })
  show()
  await user.click(await screen.findByRole('button', { name: /Ler/ }))
  const sheet = within(screen.getByRole('dialog', { name: 'Edit routine' }))
  expect(sheet.queryByLabelText('Remind me')).toBeNull()
  await user.click(sheet.getByRole('radio', { name: 'With a meal or at bedtime' }))
  await user.click(sheet.getByRole('radio', { name: /Lunch/ }))
  expect(sheet.queryByLabelText('Time')).toBeNull()
  await user.selectOptions(sheet.getByLabelText('Remind me'), '10 minutes before')
  await user.click(sheet.getByRole('button', { name: 'Save' }))
  expect(data.saveRoutines).toHaveBeenCalledWith([{ ...read, time: '13:00', anchor: 'lunch', remindMin: 10 }], [])
  expect(await screen.findByRole('button', { name: /Ler/ })).toHaveTextContent('With lunch')
  // Its own time again, or none, lets go of the meal and of a reminder without a time.
  await user.click(screen.getByRole('button', { name: /Ler/ }))
  await user.click(screen.getByRole('radio', { name: 'Any time' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(data.saveRoutines).toHaveBeenLastCalledWith([read], [])
})

test('a new lunch time takes along what goes with lunch, and keeps the other settings', async () => {
  const user = userEvent.setup()
  data.loadRoutines.mockResolvedValue([meds, iron])
  show()
  await user.click(await screen.findByRole('button', { name: 'Change meal times' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Meals and bedtime' }))
  fireEvent.change(sheet.getByLabelText('Lunch'), { target: { value: '13:00' } })
  await user.click(sheet.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(own.saveSettings).toHaveBeenCalledWith({ ...DEFAULTS, name: 'Gi', meals: { ...DEFAULTS.meals, lunch: '13:00' } }))
  expect(data.saveRoutines).toHaveBeenCalledWith([{ ...iron, time: '13:00' }], [])
  expect(await screen.findByText('Saved. 1 routine follows from tomorrow')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Ferro/ })).toHaveTextContent('13:00')
  // Today already has its own copy.
  expect(data.saveChanges).not.toHaveBeenCalled()
})

test('a meal time that was not saved says so, and stays open', async () => {
  const user = userEvent.setup()
  own.saveSettings.mockRejectedValue(new Error('boom'))
  show()
  await user.click(await screen.findByRole('button', { name: 'Change meal times' }))
  fireEvent.change(screen.getByLabelText('Dinner'), { target: { value: '20:00' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByLabelText('Dinner')).toHaveValue('20:00')
})
