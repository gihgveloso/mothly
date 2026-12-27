import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { Shell } from './App'

describe('Shell', () => {
  test('shows six tabs', () => {
    render(<Shell />)
    const names = screen.getAllByRole('tab').map((t) => t.textContent)
    expect(names).toEqual(['Today', 'My week', 'Notes', 'Coaches', 'Goals', 'Me'])
  })

  test('a tab without a feature yet says coming soon', async () => {
    render(<Shell />)
    await userEvent.click(screen.getByRole('tab', { name: 'Coaches' }))
    expect(screen.getByRole('tab', { name: 'Coaches' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
  })
})

describe('theme', () => {
  beforeEach(() => {
    localStorage.clear()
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
