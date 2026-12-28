import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'

const data = vi.hoisted(() => ({ saveProfile: vi.fn(), saveRoutines: vi.fn() }))
vi.mock('../data/day', () => data)
import { Onboarding } from './Onboarding'

beforeEach(() => {
  data.saveProfile.mockResolvedValue(undefined)
  data.saveRoutines.mockResolvedValue(undefined)
})

const next = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Next' }))

test('four steps save the profile and the routines, renamed as the person wants', async () => {
  const user = userEvent.setup()
  const done = vi.fn()
  render(<Onboarding onDone={done} />)

  await user.click(screen.getByRole('checkbox', { name: 'Health' }))
  await next(user)
  fireEvent.change(screen.getByLabelText('My day starts at'), { target: { value: '06:00' } })
  await next(user)
  await user.click(screen.getByRole('button', { name: 'One glass more' }))
  await next(user)

  await user.click(screen.getByRole('button', { name: /Take my meds/ }))
  await user.clear(screen.getByLabelText('Name'))
  await user.type(screen.getByLabelText('Name'), 'Remédio da manhã')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await user.click(screen.getByRole('button', { name: 'Add a routine' }))
  await user.type(screen.getByLabelText('Name'), 'Remédio da noite')
  await user.click(screen.getByRole('radio', { name: 'At a time' }))
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '22:00' } })
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await user.click(screen.getByRole('button', { name: 'Start my day' }))

  const profile = { focus: ['health'], dayStart: '06:00', waterGoal: 9 }
  expect(data.saveProfile).toHaveBeenCalledWith(profile)
  expect(data.saveRoutines.mock.calls[0][0]).toMatchObject([
    { title: 'Remédio da manhã', time: '06:30' },
    { title: 'Remédio da noite', time: '22:00' },
  ])
  expect(done).toHaveBeenCalledWith(profile)
})

test('a failed save keeps the answers on screen, and trying again does not duplicate routines', async () => {
  data.saveProfile.mockRejectedValueOnce(new Error('boom'))
  const user = userEvent.setup()
  const done = vi.fn()
  render(<Onboarding onDone={done} />)
  await user.click(screen.getByRole('checkbox', { name: 'Health' }))
  await next(user)
  await next(user)
  await next(user)
  await user.click(screen.getByRole('button', { name: 'Start my day' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This wasn’t saved.')
  await user.click(screen.getByRole('button', { name: 'Start my day' }))
  const [first, second] = data.saveRoutines.mock.calls
  expect(second[0][0].id).toBe(first[0][0].id)
  expect(done).toHaveBeenCalledOnce()
})
