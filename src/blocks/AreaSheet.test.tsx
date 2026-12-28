import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { DEFAULTS } from '../core/blocks'

const data = vi.hoisted(() => ({ loadRoutines: vi.fn(), saveRoutines: vi.fn() }))
vi.mock('../data/day', () => data)
import { AreaSheet } from './AreaSheet'
import { Meds } from './Meds'

const show = () => render(<AreaSheet area="meds" areas={{}} meals={DEFAULTS.meals} onAreas={() => {}} onNew={() => {}} onClose={() => {}} />)
beforeEach(() => {
  data.loadRoutines.mockReset().mockResolvedValue([])
  data.saveRoutines.mockReset().mockResolvedValue(undefined)
})

test('a new med can go with breakfast, and reminds at its time', async () => {
  const user = userEvent.setup()
  show()
  await user.type(screen.getByLabelText('Name'), 'Vitamina D')
  await user.click(screen.getByRole('radio', { name: 'With a meal or at bedtime' }))
  expect(screen.getByRole('radio', { name: /Breakfast/ })).toBeChecked()
  expect(screen.getByLabelText('Remind me')).toHaveDisplayValue('At the time')
  await user.click(screen.getByRole('button', { name: 'Add it' }))
  await waitFor(() => expect(data.saveRoutines).toHaveBeenCalledWith([expect.objectContaining({ title: 'Vitamina D', time: '08:00', anchor: 'breakfast', remindMin: 0, kind: 'fixed' })], []))
})

test('the app never suggests a dose', async () => {
  const { container } = render(<><Meds tasks={[]} onToggle={() => {}} onAdd={() => {}} /></>)
  show()
  await userEvent.click(await screen.findByRole('radio', { name: 'With a meal or at bedtime' }))
  const said = [container.ownerDocument.body.textContent, ...screen.getAllByRole('textbox').map((x) => x.getAttribute('placeholder'))].join(' ')
  expect(said).not.toMatch(/\b(mg|mcg|ml|iu|doses?|dosage|tablets?|capsules?|drops|how much|how many pills)\b/i)
})

test('says when the reminders of this device are still off', async () => {
  localStorage.clear()
  const user = userEvent.setup()
  const { unmount } = show()
  await user.click(screen.getByRole('radio', { name: 'At a time' }))
  expect(screen.getByText(/Reminders are off on this device/)).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Remind me'), 'No reminder')
  expect(screen.queryByText(/Reminders are off/)).toBeNull()
  unmount()
  localStorage.setItem('last-user', '"u1"')
  localStorage.setItem('reminders:u1', '{"on":true,"names":true}')
  show()
  await user.click(screen.getByRole('radio', { name: 'At a time' }))
  expect(screen.queryByText(/Reminders are off/)).toBeNull()
})
