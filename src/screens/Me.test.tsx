import { render, screen, waitFor } from '@testing-library/react'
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
const meds = { id: 'r1', title: 'Remédios', time: '08:00', durationMin: 5, kind: 'flexible' }
const read = { id: 'r2', title: 'Ler', time: null, durationMin: 20, kind: 'flexible' }
const show = (onProfile = vi.fn()) => render(<Me profile={profile} onProfile={onProfile} today={DAY} />)

beforeEach(() => {
  localStorage.clear()
  data.loadRoutines.mockResolvedValue([meds, read])
  data.saveRoutines.mockReset().mockResolvedValue(undefined)
  data.saveProfile.mockReset().mockResolvedValue(undefined)
  data.saveChanges.mockReset().mockResolvedValue(0)
  data.signOut.mockReset().mockResolvedValue({ error: null })
})

test('edits, adds and removes routines, and a new one joins today', async () => {
  const user = userEvent.setup()
  show()
  const first = await screen.findByRole('textbox', { name: 'Name of routine 1' })
  await user.clear(first)
  await user.type(first, 'Remédio da manhã')
  await user.click(screen.getByRole('button', { name: 'Remove Ler' }))
  await user.click(screen.getByRole('button', { name: 'Add a routine' }))
  await user.type(screen.getByRole('textbox', { name: 'Name of routine 2' }), 'Vitamina D')
  await user.click(screen.getByRole('button', { name: 'Save routines' }))

  expect(await screen.findByText('Routines saved')).toBeInTheDocument()
  const [saved, removed] = data.saveRoutines.mock.calls[0]
  expect(saved).toMatchObject([{ id: 'r1', title: 'Remédio da manhã' }, { title: 'Vitamina D', time: null }])
  expect(removed).toEqual(['r2'])
  expect(data.saveChanges).toHaveBeenCalledWith([
    { table: 'tasks', before: null, after: expect.objectContaining({ title: 'Vitamina D', date: DAY, routineId: saved[1].id }) },
  ])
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
