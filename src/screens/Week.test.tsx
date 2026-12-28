import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

const meds = { id: 'r', title: 'Remédio', time: '08:00', durationMin: 5, kind: 'fixed' as const, weekdays: [1, 2, 3, 4, 5, 6, 7], anchor: null, remindMin: null }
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

/** Seven columns of 100 px from x = 100, and fifteen hours of 100 px from y = 200. */
function layOut() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect
    const columns = [...document.querySelectorAll('.week-day')]
    if (columns.includes(this)) return rect(100 + 100 * columns.indexOf(this), 200, 100, 1500)
    if (this.matches('.week-heads')) return rect(0, 0, 800, 100)
    if (this.matches('.entry')) return rect(100, 1000, 100, 100)
    return rect(0, 0, 800, 1700)
  })
}
const mouse = { pointerId: 1, pointerType: 'mouse', button: 0 }

test('on the computer, dragging changes the day and the time, and undo goes back', async () => {
  columns.n = 2
  render(<Week />)
  const gym = await screen.findByRole('button', { name: 'Gym, 15:00' })
  layOut()
  fireEvent.pointerDown(gym, { ...mouse, clientX: 150, clientY: 1020 })
  fireEvent.pointerMove(window, { ...mouse, clientX: 350, clientY: 547 })
  // Held 20 px below its top: 527 is three hours and a quarter after 07:00.
  expect(within(screen.getByRole('group', { name: 'Wednesday, by the hour' })).getByText('10:15')).toBeInTheDocument()
  fireEvent.pointerUp(window, { ...mouse, clientX: 350, clientY: 547 })
  fireEvent.click(gym)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await screen.findByText('Gym, Wednesday, 30 December at 10:15')).toBeInTheDocument()
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ before: { id: 'gym', date: DAY, time: '15:00' }, after: { id: 'gym', date: '2026-12-30', time: '10:15' } }])
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('button', { name: 'Gym, 15:00' })).toBeInTheDocument()
})

test('dragging to the top leaves it with no time, and Escape gives up', async () => {
  columns.n = 2
  render(<Week />)
  const gym = await screen.findByRole('button', { name: 'Gym, 15:00' })
  layOut()
  const drag = (y: number) => {
    fireEvent.pointerDown(gym, { ...mouse, clientX: 150, clientY: 1020 })
    fireEvent.pointerMove(window, { ...mouse, clientX: 150, clientY: y })
  }
  drag(500)
  fireEvent.keyDown(window, { key: 'Escape' })
  fireEvent.pointerUp(window, mouse)
  expect(data.saveChanges).not.toHaveBeenCalled()
  drag(60)
  fireEvent.pointerUp(window, { ...mouse, clientX: 150, clientY: 60 })
  await waitFor(() => expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ after: { date: DAY, time: null } }]))
})

test('only the one dragged moves when it repeats, and a small slip is still a click', async () => {
  columns.n = 2
  render(<Week />)
  const [french] = await screen.findAllByRole('button', { name: 'Francês, 19:00' })
  layOut()
  fireEvent.pointerDown(french, { ...mouse, clientX: 150, clientY: 1000 })
  fireEvent.pointerMove(window, { ...mouse, clientX: 152, clientY: 1001 })
  fireEvent.pointerUp(window, mouse)
  fireEvent.click(french)
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Edit task' })).getByRole('button', { name: 'Close' }))

  fireEvent.pointerDown(french, { ...mouse, clientX: 150, clientY: 1000 })
  fireEvent.pointerMove(window, { ...mouse, clientX: 250, clientY: 1300 })
  fireEvent.pointerUp(window, { ...mouse, clientX: 250, clientY: 1300 })
  expect(await screen.findByText('Francês, Tuesday, 29 December at 18:00, only this one')).toBeInTheDocument()
  expect(saved.series).toMatchObject([{ weekdays: [1, 3], time: '19:00' }])
})

test('on the phone, holding lifts it to another day, and moving a finger still scrolls', async () => {
  await open()
  const gym = list('Monday, 28 December').getByRole('button', { name: 'Edit Gym' })
  const finger = { pointerId: 2, pointerType: 'touch', button: 0 }
  document.elementFromPoint = () => document.querySelector(`section[data-date="${NEXT}"]`)
  vi.useFakeTimers()
  try {
    fireEvent.pointerDown(gym, { ...finger, clientX: 50, clientY: 300 })
    fireEvent.pointerMove(window, { ...finger, clientX: 50, clientY: 330 })
    vi.advanceTimersByTime(600)
    fireEvent.pointerUp(window, { ...finger, clientX: 50, clientY: 330 })
    expect(data.saveChanges).not.toHaveBeenCalled()

    fireEvent.pointerDown(gym, { ...finger, clientX: 50, clientY: 300 })
    act(() => void vi.advanceTimersByTime(600))
    expect(document.querySelector(`section[data-date="${NEXT}"]`)).toHaveAttribute('data-over', 'true')
    fireEvent.pointerUp(window, { ...finger, clientX: 50, clientY: 500 })
  } finally {
    vi.useRealTimers()
  }
  await waitFor(() => expect(names('Tuesday, 29 December')).toContain('Edit Gym'))
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ after: { date: NEXT, time: '15:00' } }])
})

test('the phone also has the hours, three days at a time', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Hours' }))
  expect((await screen.findAllByRole('group', { name: /by the hour/ })).map((g) => g.getAttribute('aria-label'))).toEqual([
    'Monday, by the hour', 'Tuesday, by the hour', 'Wednesday, by the hour',
  ])
  await user.click(screen.getByRole('button', { name: 'Sunday, 3 January' }))
  expect(screen.getAllByRole('group', { name: /by the hour/ }).map((g) => g.getAttribute('data-date'))).toEqual(['2027-01-03', '2027-01-04', '2027-01-05'])
  expect(screen.getAllByRole('button', { name: 'Francês, 19:00' })).toHaveLength(1)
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

test('a time can have a reminder, and what repeats keeps it', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add to Thursday' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New task' }))
  await user.type(sheet.getByLabelText('What'), 'Dentista')
  expect(sheet.queryByLabelText('Remind me')).toBeNull()
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '14:00' } })
  await user.selectOptions(sheet.getByLabelText('Remind me'), '1 hour before')
  await user.click(sheet.getByRole('radio', { name: 'Monthly' }))
  await user.click(sheet.getByRole('button', { name: 'Add task' }))
  await waitFor(() => expect(data.saveChanges).toHaveBeenCalled())
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ table: 'series', after: { title: 'Dentista', every: 'month', remindMin: 60 } }])
})

test('without a time there is nothing to remind', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add to Thursday' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New task' }))
  await user.type(sheet.getByLabelText('What'), 'Dentista')
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '14:00' } })
  await user.selectOptions(sheet.getByLabelText('Remind me'), 'At the time')
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '' } })
  await user.click(sheet.getByRole('button', { name: 'Add task' }))
  await waitFor(() => expect(data.saveChanges).toHaveBeenCalled())
  expect(data.saveChanges.mock.calls[0][0]).toMatchObject([{ table: 'tasks', after: { title: 'Dentista', time: null, remindMin: null } }])
})
