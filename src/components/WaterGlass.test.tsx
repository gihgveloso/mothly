import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { WaterGlass } from './WaterGlass'

const surface = () => document.querySelector('.wave')!.getAttribute('d')
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

test('adds a glass, a bottle, and takes a glass back', () => {
  const onAdd = vi.fn()
  render(<WaterGlass glasses={3} goal={10} onAdd={onAdd} />)
  for (const name of ['One more glass', /bottle/, 'Take a glass back']) fireEvent.click(screen.getByRole('button', { name }))
  expect(onAdd.mock.calls).toEqual([[1], [2], [-1]])
})

test('the water rests on opening and moves when a glass is added', async () => {
  const { rerender } = render(<WaterGlass glasses={3} goal={10} onAdd={() => {}} />)
  const still = surface()
  await wait(80)
  expect(surface()).toBe(still)
  rerender(<WaterGlass glasses={4} goal={10} onAdd={() => {}} />)
  await wait(80)
  const first = surface()
  expect(first).not.toBe(still)
  await wait(80)
  expect(surface()).not.toBe(first)
})

test('with less motion, the water goes straight to its new level', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  const { rerender } = render(<WaterGlass glasses={3} goal={10} onAdd={() => {}} />)
  rerender(<WaterGlass glasses={4} goal={10} onAdd={() => {}} />)
  const there = surface()
  await wait(80)
  expect(surface()).toBe(there)
  vi.unstubAllGlobals()
})
