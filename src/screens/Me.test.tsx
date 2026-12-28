import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { DAY } from '../test/make'

const data = vi.hoisted(() => ({
  loadRoutines: vi.fn(), saveRoutines: vi.fn(), saveProfile: vi.fn(), saveChanges: vi.fn(), signOut: vi.fn(),
}))
vi.mock('../data/day', () => data)
vi.mock('../data/supabase', () => ({ supabase: { auth: { signOut: data.signOut } } }))
import { Me } from './Me'

const profile = { focus: ['health'], dayStart: '07:00', waterGoal: 8 }
const meds = { id: 'r1', title: 'Remédios', time: '08:00', durationMin: 5, kind: 'flexible', weekdays: [1, 2, 3, 4, 5, 6, 7] }
const read = { id: 'r2', title: 'Ler', time: null, durationMin: 20, kind: 'flexible', weekdays: [1, 2, 3, 4, 5, 6, 7] }
const show = (onProfile = vi.fn()) => render(<Me profile={profile} onProfile={onProfile} today={DAY} />)

beforeEach(() => {
  localStorage.clear()
  data.loadRoutines.mockResolvedValue([meds, read])
  data.saveRoutines.mockReset().mockResolvedValue(undefined)
  data.saveProfile.mockReset().mockResolvedValue(undefined)
  data.saveChanges.mockReset().mockResolvedValue(0)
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
  expect(localStorage.getItem('last-day')).toBeNull()
  expect(localStorage.getItem('profile')).toBeNull()
})
