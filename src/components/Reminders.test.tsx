import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'

const push = vi.hoisted(() => ({ readiness: vi.fn(), currentDevice: vi.fn(), turnOn: vi.fn(), turnOff: vi.fn(), setNames: vi.fn() }))
vi.mock('../data/push', () => push)
import { Reminders } from './Reminders'

beforeEach(() => {
  for (const mock of Object.values(push)) mock.mockReset().mockResolvedValue(undefined)
  push.readiness.mockReturnValue('ready')
  push.currentDevice.mockResolvedValue(null)
  push.turnOn.mockResolvedValue({ names: true })
})

test('asks only after a tap', async () => {
  render(<Reminders />)
  const button = await screen.findByRole('button', { name: 'Turn on reminders' })
  expect(push.turnOn).not.toHaveBeenCalled()
  await userEvent.click(button)
  expect(push.turnOn).toHaveBeenCalledTimes(1)
  expect(await screen.findByRole('switch', { name: /Show names/ })).toBeChecked()
  expect(screen.getByRole('button', { name: 'Turn off on this device' })).toBeInTheDocument()
})

test('names can be hidden, and go back if it was not saved', async () => {
  push.currentDevice.mockResolvedValue({ names: true })
  render(<Reminders />)
  const names = await screen.findByRole('switch', { name: /Show names/ })
  await userEvent.click(names)
  expect(push.setNames).toHaveBeenCalledWith(false)
  expect(names).not.toBeChecked()
  push.setNames.mockRejectedValue(new Error('boom'))
  await userEvent.click(names)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(names).not.toBeChecked()
})

test('outside the installed app, explains how to install', () => {
  push.readiness.mockReturnValue('install')
  render(<Reminders />)
  expect(screen.getByText(/Add to Home Screen/)).toBeInTheDocument()
  expect(screen.queryByRole('button')).toBeNull()
})

test('blocked shows where to allow it', async () => {
  push.turnOn.mockResolvedValue(null)
  render(<Reminders />)
  const button = await screen.findByRole('button', { name: 'Turn on reminders' })
  // Closing the question without an answer is not a no.
  await userEvent.click(button)
  expect(await screen.findByRole('button', { name: 'Turn on reminders' })).toBeInTheDocument()
  push.readiness.mockReturnValue('blocked')
  await userEvent.click(screen.getByRole('button', { name: 'Turn on reminders' }))
  expect(await screen.findByText(/Settings, Notifications, Mothly/)).toBeInTheDocument()
})

test('says when it could not turn on, and turns off', async () => {
  push.turnOn.mockRejectedValueOnce(new Error('boom'))
  render(<Reminders />)
  await userEvent.click(await screen.findByRole('button', { name: 'Turn on reminders' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Turn on reminders' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Turn off on this device' }))
  await waitFor(() => expect(push.turnOff).toHaveBeenCalled())
  expect(await screen.findByRole('button', { name: 'Turn on reminders' })).toBeInTheDocument()
})
