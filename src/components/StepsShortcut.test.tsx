import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createHash } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'

const steps = vi.hoisted(() => ({ loadConnection: vi.fn(), saveCode: vi.fn(), disconnect: vi.fn(), address: () => 'https://x.supabase.co/rest/v1/rpc/log_steps', publicKey: () => 'sb_publishable_x' }))
vi.mock('../data/steps', () => steps)
import { StepsShortcut } from './StepsShortcut'

beforeEach(() => {
  steps.loadConnection.mockReset().mockResolvedValue(null)
  steps.saveCode.mockReset().mockResolvedValue(undefined)
  steps.disconnect.mockReset().mockResolvedValue(undefined)
})

test('makes a code, shows it once, and only its hash is saved', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<StepsShortcut onClose={() => {}} />)
  await user.click(await screen.findByRole('button', { name: 'Make my code' }))
  const code = (await screen.findByLabelText('token')) as HTMLInputElement
  expect(code.value).toMatch(/^[0-9a-f]{64}$/)
  expect(steps.saveCode).toHaveBeenCalledWith(createHash('sha256').update(code.value).digest('hex'))
  expect(screen.getByLabelText('Address')).toHaveValue('https://x.supabase.co/rest/v1/rpc/log_steps')
  expect(screen.getByLabelText('apikey')).toHaveValue('sb_publishable_x')
  unmount()

  steps.loadConnection.mockResolvedValue({ usedAt: null })
  render(<StepsShortcut onClose={() => {}} />)
  expect(await screen.findByText(/Nothing has arrived yet/)).toBeInTheDocument()
  expect(screen.queryByLabelText('token')).toBeNull()
})

test('says when steps last arrived, and disconnects', async () => {
  steps.loadConnection.mockResolvedValue({ usedAt: new Date(2026, 11, 28, 21, 4).toISOString() })
  render(<StepsShortcut onClose={() => {}} />)
  expect(await screen.findByText(/28 December, 21:04/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
  await waitFor(() => expect(steps.disconnect).toHaveBeenCalled())
  expect(await screen.findByRole('button', { name: 'Make my code' })).toBeInTheDocument()
})

test('a new code warns that the old one stops, and a failure shows no code', async () => {
  steps.loadConnection.mockResolvedValue({ usedAt: null })
  steps.saveCode.mockRejectedValue(new Error('boom'))
  render(<StepsShortcut onClose={() => {}} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Make a new code' }))
  const ask = within(screen.getByRole('group', { name: 'Make a new code?' }))
  expect(steps.saveCode).not.toHaveBeenCalled()
  await userEvent.click(ask.getByRole('button', { name: 'Make it' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.queryByLabelText('token')).toBeNull()
})
