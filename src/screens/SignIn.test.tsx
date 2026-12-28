import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'

const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn(), signInWithOAuth: vi.fn() }))
vi.mock('../data/supabase', () => ({ supabase: { auth }, configured: true }))
import { SignIn } from './SignIn'

beforeEach(() => {
  auth.signInWithOtp.mockResolvedValue({ error: null })
  auth.verifyOtp.mockResolvedValue({ error: null })
})

async function askForCode(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Email'), ' gi@example.com ')
  await user.click(screen.getByRole('button', { name: 'Email me a code' }))
}

test('SignIn verifies email code', async () => {
  const user = userEvent.setup()
  render(<SignIn />)
  await askForCode(user)
  expect(auth.signInWithOtp).toHaveBeenCalledWith({ email: 'gi@example.com' })

  await user.type(await screen.findByLabelText('Code'), '123 456')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(auth.verifyOtp).toHaveBeenCalledWith({ email: 'gi@example.com', token: '123456', type: 'email' })
})

test('a wrong code explains what to do and keeps the screen', async () => {
  auth.verifyOtp.mockResolvedValue({ error: { message: 'Token has expired or is invalid', code: 'otp_expired' } })
  const user = userEvent.setup()
  render(<SignIn />)
  await askForCode(user)
  await user.type(await screen.findByLabelText('Code'), '000000')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('That code didn’t work. Check the latest email or send a new code.')
  expect(screen.getByLabelText('Code')).toBeInTheDocument()
})

test('Google stays hidden until it is configured', () => {
  const { unmount } = render(<SignIn />)
  expect(screen.queryByRole('button', { name: /Google/ })).toBeNull()
  unmount()
  render(<SignIn google />)
  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
})

test('says it is sending, and explains when the email server fails', async () => {
  let answer = (_: unknown) => {}
  auth.signInWithOtp.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  const user = userEvent.setup()
  render(<SignIn />)
  await askForCode(user)
  expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
  answer({ error: { status: 504, message: 'upstream request timeout' } })
  expect(await screen.findByRole('alert')).toHaveTextContent('The email server didn’t answer.')
  expect(screen.getByRole('button', { name: 'Email me a code' })).toBeEnabled()
})
