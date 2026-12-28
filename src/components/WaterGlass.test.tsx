import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { WaterGlass } from './WaterGlass'

const pouring = () => document.querySelector('.stream') !== null

test('adds a glass, a bottle, and takes a glass back', () => {
  const onAdd = vi.fn()
  render(<WaterGlass glasses={3} goal={10} onAdd={onAdd} />)
  for (const name of ['One more glass', /bottle/, 'Take a glass back']) fireEvent.click(screen.getByRole('button', { name }))
  expect(onAdd.mock.calls).toEqual([[1], [2], [-1]])
})

test('water pours in when a glass is added, not on opening or when one is taken back', () => {
  const { rerender } = render(<WaterGlass glasses={3} goal={10} onAdd={() => {}} />)
  expect(pouring()).toBe(false)
  rerender(<WaterGlass glasses={4} goal={10} onAdd={() => {}} />)
  expect(pouring()).toBe(true)
  rerender(<WaterGlass glasses={3} goal={10} onAdd={() => {}} />)
  expect(pouring()).toBe(false)
})
