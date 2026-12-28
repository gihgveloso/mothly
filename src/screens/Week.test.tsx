import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Range } from '../core/series'
import { applyToRange } from '../core/series'
import type { Change } from '../core/types'
import { DataError } from '../data/errors'
import { DAY, NEXT, at, series, task } from '../test/make'

const data = vi.hoisted(() => ({ loadRange: vi.fn(), loadImported: vi.fn(), saveChanges: vi.fn() }))
vi.mock('../data/calendar', () => data)
vi.mock('../data/day', () => data)
vi.mock('../data/useNow', () => ({ useNow: () => at('13:00') }))
const columns = vi.hoisted(() => ({ n: 1 }))
vi.mock('../components/useColumns', () => ({ useColumns: () => columns.n }))
import { Week } from './Week'

const meds = { id: 'r', title: 'Remédio', time: '08:00', durationMin: 5, kind: 'fixed' as const, weekdays: [1, 2, 3, 4, 5, 6, 7] }
let saved: Range

beforeEach(() => {
  localStorage.clear()
  columns.n = 1
  saved = {
    tasks: [task({ id: 'gym', title: 'Gym', time: '15:00', life: 'sport' }), task({ id: 'gift', title: 'Gift', date: NEXT })],
    series: [series({ title: 'Francês', time: '19:00', life: 'study', weekdays: [1, 3], startsOn: '2026-12-21' })],
    skips: [], routines: [meds], routineSkips: [],
  }
  data.loadRange.mockReset().mockImplementation(async () => saved)
  data.loadImported.mockReset().mockResolvedValue([])
  data.saveChanges.mockReset().mockImplementation(async (changes: Change[]) => {
    saved = applyToRange(saved, changes)
    return 0
  })
})

const list = (name: string) => within(screen.getByRole('list', { name }))
const names = (name: string) => list(name).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
async function open() {
  render(<Week />)
  await screen.findByRole('list', { name: 'Monday, 28 December' })
  return userEvent.setup()
}

test('each day has its things, with the routines on the days ahead', async () => {
  await open()
  expect(names('Monday, 28 December')).toEqual(['Edit Gym', 'Edit Francês'])
  expect(names('Tuesday, 29 December')).toEqual(['Edit Remédio', 'Edit Gift'])
  expect(names('Wednesday, 30 December')).toEqual(['Edit Remédio', 'Edit Francês'])
  // A day ahead is arranged, not ticked.
  expect(list('Monday, 28 December').getByRole('checkbox', { name: 'Gym' })).toBeInTheDocument()
  expect(list('Tuesday, 29 December').queryByRole('checkbox')).toBeNull()
})

test('the labels hide and show, and the choice stays', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Routines' }))
  await user.click(screen.getByRole('button', { name: 'Study' }))
  expect(names('Tuesday, 29 December')).toEqual(['Edit Gift'])
  expect(screen.getAllByText('Open, for now.').length).toBeGreaterThan(0)
  expect(JSON.parse(localStorage.getItem('week-hidden')!)).toEqual(['routines', 'study'])
})

test('week and month switch and keep the date', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Tuesday, 29 December' }))
  await user.click(screen.getByRole('button', { name: 'Month' }))
  expect(data.loadRange).toHaveBeenLastCalledWith('2026-11-30', '2027-01-03')
  const picked = await screen.findByRole('button', { name: 'Tuesday, 29 December, 1 thing' })
  expect(picked).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Next month' }))
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('January 2027')
  await user.click(screen.getByRole('button', { name: 'Next month' }))
  // February has no 29th in 2027.
  expect(await screen.findByRole('button', { name: /^Sunday, 28 February/ })).toHaveAttribute('aria-pressed', 'true')
})

test('changing only one keeps the others, and undo goes back', async () => {
  const user = await open()
  await user.click(list('Wednesday, 30 December').getByRole('button', { name: 'Edit Francês' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Edit task' }))
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '20:00' } })
  await user.click(sheet.getByRole('button', { name: 'Save changes' }))
  await user.click(sheet.getByRole('button', { name: 'Only this one' }))
  expect(await screen.findByText('Francês, Wednesday, 30 December')).toBeInTheDocument()
  expect(list('Wednesday, 30 December').getByText('20:00')).toBeInTheDocument()
  expect(list('Monday, 28 December').getByText('19:00')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(list('Wednesday, 30 December').queryByText('20:00')).toBeNull())
  expect(list('Wednesday, 30 December').getByText('19:00')).toBeInTheDocument()
})

test('a birthday comes back every year', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add to Thursday' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New task' }))
  await user.type(sheet.getByLabelText('What'), 'Ana')
  await user.click(sheet.getByRole('checkbox', { name: 'It’s a birthday' }))
  expect(sheet.queryByLabelText('Time')).toBeNull()
  await user.click(sheet.getByRole('button', { name: 'Add task' }))
  await waitFor(() => expect(names('Thursday, 31 December')).toEqual(['Edit Remédio', 'Edit Ana']))
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ table: 'series', after: { every: 'year', birthday: true, life: 'family', time: null, startsOn: '2026-12-31' } }])
})

test('on the computer the hours show, and an empty place starts something there', async () => {
  columns.n = 2
  render(<Week />)
  expect(await screen.findByRole('button', { name: 'Gym, 15:00' })).toBeInTheDocument()
  const friday = screen.getByRole('group', { name: 'Friday, by the hour' })
  vi.spyOn(friday, 'getBoundingClientRect').mockReturnValue({ top: 0, height: 1500 } as DOMRect)
  fireEvent.click(friday, { clientY: 250 }) // fifteen hours from 07:00
  expect(within(screen.getByRole('dialog', { name: 'New task' })).getByLabelText('Time')).toHaveValue('09:30')
})

test('the cycle only shows for whoever keeps it, and asks nothing of the server', async () => {
  localStorage.setItem('cycle:', JSON.stringify({ start: DAY, length: 28, period: 2 }))
  const user = await open()
  const marked = () => [...document.querySelectorAll('[data-date][data-cycle="true"]')].map((e) => e.getAttribute('data-date'))
  expect(marked()).toEqual([DAY, NEXT])
  const calls = data.loadRange.mock.calls.length
  await user.click(screen.getByRole('button', { name: 'Cycle' }))
  expect(marked()).toEqual([])
  expect(data.loadRange.mock.calls.length).toBe(calls)
  expect(JSON.stringify(data.loadRange.mock.calls)).not.toMatch(/cycle|period/)
})

test('offline explains itself, and a change that was not saved goes back', async () => {
  data.loadRange.mockRejectedValueOnce(new DataError('offline', 'x'))
  render(<Week />)
  expect(await screen.findByText(/You’re offline/)).toBeInTheDocument()
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('checkbox', { name: 'Gym' })
  data.saveChanges.mockRejectedValueOnce(new DataError('offline', 'x'))
  data.loadRange.mockRejectedValue(new DataError('offline', 'x'))
  await user.click(await screen.findByRole('checkbox', { name: 'Gym' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('this wasn’t saved')
  expect(screen.getByRole('checkbox', { name: 'Gym' })).not.toBeChecked()
})

test('an open week invites, never scolds', async () => {
  saved = { tasks: [], series: [], skips: [], routines: [], routineSkips: [] }
  render(<Week />)
  expect(await screen.findByText(/This week is open/)).toBeInTheDocument()
})

test('a calendar file shows what will come in, and can be undone', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Import a calendar' }))
  const text = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Prova\r\nDTSTART:20261231T130000Z\r\nDTEND:20261231T140000Z\r\nEND:VEVENT\r\nEND:VCALENDAR'
  await user.upload(screen.getByLabelText('Calendar file'), new File([text], 'aulas.ics', { type: 'text/calendar' }))
  expect(await screen.findByText('1 event')).toBeInTheDocument()
  await user.click(screen.getByRole('radio', { name: 'Study' }))
  await user.click(screen.getByRole('button', { name: 'Bring them in' }))
  await waitFor(() => expect(names('Thursday, 31 December')).toContain('Edit Prova'))
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ after: { title: 'Prova', time: '10:00', life: 'study', sourceUid: 'a' } }])
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(names('Thursday, 31 December')).not.toContain('Edit Prova'))
})
