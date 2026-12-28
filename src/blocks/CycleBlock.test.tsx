import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { addDays } from '../core/date'
import { writeCycle } from '../data/cycle'
import { DAY } from '../test/make'
import { CycleBlock } from './CycleBlock'

const offer = () => screen.queryByRole('button', { name: 'Make today lighter' })
const lighter = vi.fn()
const show = (over: { minimum?: boolean; onLighter?: () => void } = {}) => render(<CycleBlock date={DAY} minimum={false} onLighter={lighter} {...over} />)
const began = (daysAgo: number) => writeCycle({ start: addDays(DAY, -daysAgo), length: 28, period: 5 })

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('last-user', '"u1"')
  lighter.mockReset()
})

test('offers a lighter day during the period, never changes by itself', async () => {
  began(1)
  show()
  expect(offer()).toBeInTheDocument()
  expect(lighter).not.toHaveBeenCalled()
  await userEvent.click(offer()!)
  expect(lighter).toHaveBeenCalledTimes(1)
})

test('offers it with low energy on any day, and only then', async () => {
  began(10)
  show()
  expect(offer()).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Good' }))
  expect(offer()).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Low' }))
  expect(offer()).toBeInTheDocument()
  expect(lighter).not.toHaveBeenCalled()
})

test('is not offered twice on a minimum day, nor on another day', () => {
  began(1)
  const { unmount } = show({ minimum: true })
  expect(offer()).toBeNull()
  unmount()
  show({ onLighter: undefined })
  expect(offer()).toBeNull()
})

test('says that deleting the app erases the cycle', () => {
  began(1)
  show()
  expect(screen.getByText(/Deleting the app from your phone erases it too/)).toBeInTheDocument()
})
