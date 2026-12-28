import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DataError } from './data/errors'
import { day } from './test/make'

const data = vi.hoisted(() => ({
  loadDay: vi.fn(), loadProfile: vi.fn(), loadRoutines: vi.fn(), saveChanges: vi.fn(), saveProfile: vi.fn(), saveRoutines: vi.fn(),
}))
vi.mock('./data/day', () => data)
vi.mock('./data/blocks', () => {
  const none = async () => []
  return { loadGlances: none, loadExtras: none, loadGoals: none, loadItems: none, countSteps: async () => 0, loadSettings: async () => (await import('./core/blocks')).DEFAULTS }
})
const push = vi.hoisted(() => ({ keepDevice: vi.fn(async () => {}) }))
vi.mock('./data/push', () => push)
vi.mock('./data/books', () => ({ loadBooks: async () => [] }))
vi.mock('./data/inbox', () => ({ loadInbox: async () => [] }))
vi.mock('./data/supabase', () => ({ configured: true, supabase: { auth: {} } }))
const session = vi.hoisted(() => ({ user: 'u1' as string | null | undefined }))
vi.mock('./data/useSession', () => ({ useSession: () => session.user }))
import { App } from './App'

const profile = { focus: [], dayStart: '07:00', waterGoal: 8 }

beforeEach(() => {
  localStorage.clear()
  session.user = 'u1'
  data.loadDay.mockResolvedValue(day())
  data.loadProfile.mockResolvedValue(profile)
  data.loadRoutines.mockResolvedValue([])
})

describe('App', () => {
  test('shows six tabs', async () => {
    render(<App />)
    const names = (await screen.findAllByRole('tab')).map((t) => t.textContent)
    expect(names).toEqual(['Today', 'My week', 'Notes', 'Coaches', 'Goals', 'Me'])
    expect(push.keepDevice).toHaveBeenCalled()
  })

  test('a tab without a feature yet says coming soon', async () => {
    render(<App />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Coaches' }))
    expect(screen.getByRole('tab', { name: 'Coaches' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })

  test('signed out shows the sign-in screen', () => {
    session.user = null
    render(<App />)
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeInTheDocument()
  })

  test('a new person answers the questions first', async () => {
    data.loadProfile.mockResolvedValue(null)
    render(<App />)
    expect(await screen.findByRole('checkbox', { name: 'Health' })).toBeInTheDocument()
  })

  test('offline uses the saved profile, never the questions', async () => {
    const { unmount } = render(<App />)
    await screen.findAllByRole('tab')
    unmount()
    data.loadProfile.mockRejectedValue(new DataError('offline', 'x'))
    render(<App />)
    expect(await screen.findAllByRole('tab')).toHaveLength(6)
  })
})

describe('theme', () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme
    vi.resetModules()
  })

  test('theme persists', async () => {
    const first = await import('./theme')
    first.setTheme('blue')
    expect(document.documentElement.dataset.theme).toBe('blue')

    delete document.documentElement.dataset.theme
    vi.resetModules()
    await import('./theme')
    expect(document.documentElement.dataset.theme).toBe('blue')
  })

  test('starts on plum and ignores an unknown saved value', async () => {
    localStorage.setItem('theme', 'neon')
    await import('./theme')
    expect(document.documentElement.dataset.theme).toBe('plum')
  })
})
