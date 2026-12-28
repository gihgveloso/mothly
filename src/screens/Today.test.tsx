import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { applyChanges } from '../core/apply'
import { DEFAULTS } from '../core/blocks'
import type { Book, Change, DayState } from '../core/types'
import { DataError } from '../data/errors'
import { DAY, NEXT, at, book, day, goal, task } from '../test/make'

const data = vi.hoisted(() => ({ loadDay: vi.fn(), saveChanges: vi.fn() }))
vi.mock('../data/day', () => data)
const own = vi.hoisted(() => ({
  loadGlances: vi.fn(), loadExtras: vi.fn(), loadSettings: vi.fn(), saveSettings: vi.fn(),
  loadGoals: vi.fn(), saveGoal: vi.fn(), removeGoal: vi.fn(), loadItems: vi.fn(), saveItem: vi.fn(), tickItem: vi.fn(), removeItem: vi.fn(), countSteps: vi.fn(),
}))
vi.mock('../data/blocks', () => own)
const shelf = vi.hoisted(() => ({ loadBooks: vi.fn(), saveBook: vi.fn(), removeBook: vi.fn() }))
vi.mock('../data/books', () => shelf)
const calendar = vi.hoisted(() => ({ loadAhead: vi.fn(), loadSeries: vi.fn() }))
vi.mock('../data/calendar', () => calendar)
vi.mock('../data/inbox', () => ({ loadInbox: async () => [] }))
const ai = vi.hoisted(() => ({
  interpret: vi.fn(),
  InterpretError: class extends Error {
    constructor(readonly reason: string) {
      super(reason)
    }
  },
}))
vi.mock('../data/interpret', () => ({ ...ai, interpretProblem: (r: string) => r }))
vi.mock('../data/useNow', () => ({ useNow: () => at('13:00') }))
import { Today } from './Today'

const profile = { focus: [], dayStart: '07:00', waterGoal: 8 }
let saved: DayState

beforeEach(() => {
  localStorage.clear()
  for (const mock of Object.values(own)) mock.mockReset().mockResolvedValue(undefined)
  for (const load of [own.loadGlances, own.loadExtras, own.loadGoals, own.loadItems]) load.mockResolvedValue([])
  own.loadSettings.mockResolvedValue(DEFAULTS)
  own.countSteps.mockResolvedValue(0)
  shelf.loadBooks.mockReset().mockResolvedValue([])
  shelf.saveBook.mockReset().mockResolvedValue(undefined)
  calendar.loadSeries.mockReset().mockResolvedValue([])
  saved = day([
    task({ id: 'meds', title: 'Remédios', time: '08:00', done: true, kind: 'fixed' }),
    task({ id: 'gym', title: 'Gym', time: '15:00' }),
    task({ id: 'read', title: 'Read', time: '20:00' }),
  ])
  data.loadDay.mockImplementation(async () => saved)
  data.saveChanges.mockReset().mockImplementation(async (changes: Change[]) => {
    saved = applyChanges(saved, changes)
    return 0
  })
})

async function open() {
  render(<Today profile={profile} onProfile={() => {}} />)
  await screen.findByRole('checkbox', { name: 'Gym' })
  return userEvent.setup()
}

test('groups the day and marks Next', async () => {
  await open()
  expect(within(screen.getByRole('list', { name: 'Morning' })).getByText('Remédios')).toBeInTheDocument()
  const gym = within(screen.getByRole('list', { name: 'Afternoon' })).getByRole('listitem')
  expect(gym).toHaveTextContent('Next')
  expect(within(screen.getByRole('list', { name: 'Evening' })).getByRole('listitem')).not.toHaveTextContent('Next')
})

test('ticks and unticks a task', async () => {
  const user = await open()
  await user.click(screen.getByRole('checkbox', { name: 'Gym' }))
  expect(screen.getByRole('checkbox', { name: 'Gym' })).toBeChecked()
  await user.click(screen.getByRole('checkbox', { name: 'Remédios' }))
  expect(screen.getByRole('checkbox', { name: 'Remédios' })).not.toBeChecked()
  await waitFor(() => expect(saved.tasks.map((t) => t.done)).toEqual([false, true, false]))
})

test('tap glass adds 1, and one can be taken back', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add a glass of water' }))
  await user.click(screen.getByRole('button', { name: 'Add a glass of water' }))
  await user.click(screen.getByRole('button', { name: 'Undo the last water' }))
  expect(screen.getByRole('region', { name: 'Water' })).toHaveTextContent('1 of 8 glasses')
  await waitFor(() => expect(saved.log.waterGlasses).toBe(1))
})

test('sleep dial works with keyboard', async () => {
  const user = await open()
  const dial = screen.getByRole('slider', { name: 'Sleep' })
  expect(dial).toHaveAttribute('aria-valuetext', 'Not logged')
  dial.focus()
  await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}')
  expect(dial).toHaveAttribute('aria-valuetext', '7 h 30 min')
  await waitFor(() => expect(saved.log.sleepMin).toBe(450))
  await user.click(screen.getByRole('button', { name: 'Clear sleep' }))
  await waitFor(() => expect(saved.log.sleepMin).toBeNull())
})

test('mood stormy offers minimum day', async () => {
  const user = await open()
  expect(screen.queryByText(/three small things/)).toBeNull()
  await user.click(screen.getByRole('radio', { name: 'Stormy' }))
  const offer = screen.getByRole('region', { name: 'How do you feel?' })
  await user.click(within(offer).getByRole('button', { name: 'Make it a minimum day' }))
  await waitFor(() => expect(saved.log).toMatchObject({ mood: 'stormy', minimum: true }))
  expect(screen.queryByText(/three small things/)).toBeNull()
})

test('Shift asks 15/30/60, says what moved and can be undone', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Shift' }))
  const options = within(screen.getByRole('group', { name: 'How late are you running?' })).getAllByRole('button')
  expect(options.map((b) => b.textContent)).toEqual(['15 min', '30 min', '1 hour'])
  await user.click(options[1])
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['08:00', '15:30', '20:30']))
  expect(await screen.findByText('2 things moved')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['08:00', '15:00', '20:00']))
})

test('creates a task', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add a task' }))
  const sheet = screen.getByRole('dialog', { name: 'New task' })
  await user.type(within(sheet).getByLabelText('What'), 'Call mum')
  fireEvent.change(within(sheet).getByLabelText('Time'), { target: { value: '19:00' } })
  await user.click(within(sheet).getByRole('button', { name: 'Add task' }))
  expect(await screen.findByRole('checkbox', { name: 'Call mum' })).toBeInTheDocument()
  expect(saved.tasks[3]).toMatchObject({ title: 'Call mum', time: '19:00', date: DAY, kind: 'flexible' })
})

test('edits a task to another day, and deletes one with undo', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Edit Gym' }))
  let sheet = screen.getByRole('dialog', { name: 'Edit task' })
  fireEvent.change(within(sheet).getByLabelText('Day'), { target: { value: NEXT } })
  await user.click(within(sheet).getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Gym' })).toBeNull())
  expect(data.saveChanges.mock.calls[0][0][0].after).toMatchObject({ date: NEXT, time: '15:00' })

  await user.click(screen.getByRole('button', { name: 'Edit Read' }))
  sheet = screen.getByRole('dialog', { name: 'Edit task' })
  await user.click(within(sheet).getByRole('button', { name: 'Delete task' }))
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Read' })).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('checkbox', { name: 'Read' })).toBeInTheDocument()
})

test('a change that was not saved is taken back and explained', async () => {
  const user = await open()
  data.saveChanges.mockRejectedValue(new DataError('other', 'x'))
  await user.click(screen.getByRole('checkbox', { name: 'Gym' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('This wasn’t saved.')
  expect(screen.getByRole('checkbox', { name: 'Gym' })).not.toBeChecked()
})

test('offline says which day is on screen', async () => {
  localStorage.setItem('last-day', JSON.stringify(saved))
  data.loadDay.mockRejectedValue(new DataError('offline', 'x'))
  await open()
  expect(screen.getByText('You’re offline. This is Monday as last loaded, and changes won’t be saved.')).toBeInTheDocument()
})

test('the closest task is on top, and starting it runs a timer that finishes it', async () => {
  const user = await open()
  expect(screen.getByText('15:00 Gym, 30 min')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Start Gym now' }))
  expect(screen.getByRole('timer')).toHaveTextContent(/^(30:00|29:5\d)$/)
  await user.click(screen.getByRole('button', { name: 'Finish Gym' }))
  await waitFor(() => expect(saved.tasks[1].done).toBe(true))
  expect(screen.queryByRole('timer')).toBeNull()
})

test('another day of the week opens without starting it, and there is a way back', async () => {
  const user = await open()
  calendar.loadAhead.mockResolvedValue({ ...day([task({ id: 'dentist', title: 'Dentist', date: NEXT })]), date: NEXT })
  await user.click(screen.getByRole('button', { name: 'Tuesday, 29 December' }))
  expect(await screen.findByRole('checkbox', { name: 'Dentist' })).toBeInTheDocument()
  expect(data.loadDay).not.toHaveBeenCalledWith(NEXT)
  expect(JSON.parse(localStorage.getItem('last-day')!).date).toBe(DAY)
  await user.click(screen.getByRole('button', { name: 'Back to today' }))
  expect(await screen.findByRole('checkbox', { name: 'Gym' })).toBeInTheDocument()
})

test('tomorrow can be arranged ahead: a routine changed there is written down for that day only', async () => {
  const user = await open()
  const pill = task({ id: `r1:${NEXT}`, title: 'Remédio', time: '08:00', date: NEXT, routineId: 'r1' })
  calendar.loadAhead.mockResolvedValue({ ...day([pill]), date: NEXT })
  await user.click(screen.getByRole('button', { name: 'Tuesday, 29 December' }))
  await user.click(await screen.findByRole('button', { name: 'Edit Remédio' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Edit task' }))
  expect(sheet.getByText(/comes from your routines/)).toBeInTheDocument()
  fireEvent.change(sheet.getByLabelText('Time'), { target: { value: '09:30' } })
  await user.click(sheet.getByRole('button', { name: 'Save changes' }))
  await waitFor(() => expect(data.saveChanges).toHaveBeenCalled())
  const [first, second] = data.saveChanges.mock.calls[0][0]
  expect(first).toMatchObject({ before: null, after: { title: 'Remédio', time: '08:00', routineId: 'r1', date: NEXT } })
  expect(second).toMatchObject({ before: { id: first.after.id }, after: { id: first.after.id, time: '09:30', routineId: 'r1' } })
  expect(screen.getAllByRole('button', { name: 'Edit Remédio' })).toHaveLength(1)
})

test('a task can repeat on chosen days, and asks what to change afterwards', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Add a task' }))
  let sheet = within(screen.getByRole('dialog', { name: 'New task' }))
  await user.type(sheet.getByLabelText('What'), 'Pilates')
  await user.click(sheet.getByRole('radio', { name: 'Sport' }))
  await user.click(sheet.getByRole('radio', { name: 'Weekly' }))
  await user.click(sheet.getByRole('checkbox', { name: 'Thursday' }))
  await user.click(sheet.getByRole('button', { name: 'Add task' }))
  await waitFor(() => expect(data.saveChanges).toHaveBeenCalled())
  const [made, joined] = data.saveChanges.mock.calls[0][0]
  expect(made).toMatchObject({ table: 'series', after: { title: 'Pilates', life: 'sport', weekdays: [1, 4], startsOn: DAY } })
  expect(joined).toMatchObject({ table: 'tasks', after: { title: 'Pilates', seriesId: made.after.id } })
  expect(await screen.findByText('Pilates, every Mon and Thu')).toBeInTheDocument()

  calendar.loadSeries.mockResolvedValue([made.after])
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Pilates' })).toBeNull())
})

test('hides a block, changes the order, and remembers it', async () => {
  const user = await open()
  expect(screen.getByRole('region', { name: 'Cycle' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Choose blocks' }))
  await user.click(screen.getByRole('switch', { name: /Cycle/ }))
  await user.click(screen.getByRole('button', { name: 'Change the order' }))
  await user.click(screen.getByRole('button', { name: 'Move Water up' }))
  expect(screen.queryByRole('region', { name: 'Cycle' })).toBeNull()
  await waitFor(() => expect(own.saveSettings).toHaveBeenCalledTimes(2))
  expect(own.saveSettings.mock.lastCall![0]).toMatchObject({ hidden: ['cycle'] })
  expect(own.saveSettings.mock.lastCall![0].order.slice(0, 2)).toEqual(['water', 'sleep'])
})

test('blocks trade places on the page itself, and one can be hidden there', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Arrange' }))
  screen.getByRole('button', { name: /^Move Sleep/ }).focus()
  await user.keyboard('{ArrowRight}')
  await waitFor(() => expect(own.saveSettings.mock.lastCall![0].order.slice(0, 3)).toEqual(['water', 'sleep', 'feel']))
  await user.click(screen.getByRole('button', { name: 'Hide Reading' }))
  expect(screen.queryByRole('region', { name: 'Reading' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Done' }))
  expect(screen.queryByRole('button', { name: /^Move Sleep/ })).toBeNull()
})

test('a routine chosen for Meds shows there, and ticking it ticks the day', async () => {
  saved = day([task({ id: 'pill', title: 'Remédio da noite', time: '20:00', routineId: 'r1' })])
  own.loadSettings.mockResolvedValue({ ...DEFAULTS, areas: { r1: 'meds' } })
  render(<Today profile={profile} onProfile={() => {}} />)
  const meds = await screen.findByRole('region', { name: 'Meds and supplements' })
  await userEvent.click(await within(meds).findByRole('button', { name: /Remédio da noite/ }))
  await waitFor(() => expect(saved.tasks[0].done).toBe(true))
  expect(screen.getByRole('checkbox', { name: 'Remédio da noite' })).toBeChecked()
})

test('steps, workout and a list item are saved', async () => {
  const user = await open()
  await user.click(within(screen.getByRole('region', { name: 'Steps' })).getByRole('button', { name: '1,000' }))
  await waitFor(() => expect(saved.extras).toMatchObject({ date: DAY, steps: 1000 }))
  screen.getByRole('button', { name: 'Complete the workout' }).focus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(saved.extras).toMatchObject({ steps: 1000, workout: true }))
  await user.type(screen.getByRole('textbox', { name: 'Add to Groceries' }), 'ovos, leite e café{Enter}')
  await waitFor(() => expect(own.saveItem.mock.calls.map(([i]) => i.title)).toEqual(['ovos', 'leite', 'café']))
})

test('pages said out loud show in the Reading block, with the task ticked', async () => {
  ai.interpret.mockResolvedValue({ heard: 'x', question: null, actions: [{ type: 'add_pages', pages: 20 }, { type: 'complete_task', taskId: 'read' }] })
  const user = await open()
  await user.type(screen.getByRole('textbox', { name: 'Or type it here' }), 'li 20 páginas{Enter}')
  const reading = within(screen.getByRole('region', { name: 'Reading' }))
  expect(await reading.findByText('20')).toBeInTheDocument()
  expect(reading.getByRole('listitem', { name: 'Monday, 20 pages' })).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Read' })).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.extras.pages).toBe(0))
  expect(screen.getByRole('checkbox', { name: 'Read' })).not.toBeChecked()
})

test('without the new tables the day still works, and it says what is missing', async () => {
  own.loadExtras.mockRejectedValue(new DataError('setup', 'x'))
  await open()
  expect(await screen.findByText(/002_blocks.sql/)).toBeInTheDocument()
  expect(screen.getByRole('checkbox', { name: 'Gym' })).toBeEnabled()
})

test('the last days show next to today', async () => {
  own.loadGlances.mockResolvedValue([{ date: '2026-12-27', water: 6, sleep: 420, mood: 'rainy', tasks: 2, open: 0 }])
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'One more glass' }))
  const water = within(screen.getByRole('list', { name: 'Water in the last seven days' }))
  expect(await water.findByRole('listitem', { name: 'Sunday, 6 glasses' })).toBeInTheDocument()
  expect(water.getByRole('listitem', { name: 'Monday, 1 glass' })).toBeInTheDocument()
  expect(screen.getByRole('listitem', { name: 'Sunday, Rainy' })).toBeInTheDocument()
})

test('cancelling the arranging puts every block back, also with Escape', async () => {
  const user = await open()
  for (const leave of [() => user.click(screen.getByRole('button', { name: 'Cancel' })), () => user.keyboard('{Escape}')]) {
    await user.click(screen.getByRole('button', { name: 'Arrange' }))
    screen.getByRole('button', { name: /^Move Sleep/ }).focus()
    await user.keyboard('{ArrowRight}')
    await user.click(screen.getByRole('button', { name: 'Hide Reading' }))
    await leave()
    expect(screen.getByRole('region', { name: 'Reading' })).toBeInTheDocument()
    await waitFor(() => expect(own.saveSettings.mock.lastCall![0]).toMatchObject({ order: DEFAULTS.order, hidden: [] }))
    expect(screen.getByRole('button', { name: 'Arrange' })).toBeInTheDocument()
  }
})

test('Plan with AI places what was forgotten, works without the AI, and can be undone', async () => {
  vi.useFakeTimers({ now: at('13:00'), toFake: ['Date'] })
  saved = day([task({ id: 'gym', title: 'Gym', time: '07:00', durationMin: 60 }), task({ id: 'read', title: 'Read' })])
  ai.interpret.mockResolvedValueOnce({ heard: '', question: null, actions: [{ type: 'move_task', taskId: 'read', date: DAY, time: '17:00' }] })
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Plan with AI' }))
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['13:00', '17:00']))
  await user.click(within(screen.getByRole('region', { name: 'Tell me your day' })).getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['07:00', null]))

  ai.interpret.mockRejectedValueOnce(new ai.InterpretError('ai_unavailable'))
  await user.click(screen.getByRole('button', { name: 'Plan with AI' }))
  await waitFor(() => expect(saved.tasks.map((t) => t.time)).toEqual(['13:00', '14:00']))
  expect(screen.getByRole('alert')).toHaveTextContent('first free times')
  vi.useRealTimers()
})

test('a chip under the rings brings its block to the middle, and a tall block from its top', async () => {
  const user = await open()
  const block = document.getElementById('block-water')!
  const scroll = (block.scrollIntoView = vi.fn())
  const chip = within(screen.getByRole('navigation', { name: 'Jump to a block' })).getByRole('link', { name: /Water/ })
  await user.click(chip)
  expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ block: 'center' }))
  expect(block).toHaveFocus()
  block.getBoundingClientRect = () => ({ height: window.innerHeight }) as DOMRect
  await user.click(chip)
  expect(scroll).toHaveBeenLastCalledWith(expect.objectContaining({ block: 'start' }))
})

/** Keeps the shelf as the database would. */
function withBooks(...books: Book[]) {
  let kept = books
  shelf.loadBooks.mockImplementation(async () => kept)
  shelf.saveBook.mockImplementation(async (b: Book) => void (kept = kept.map((x) => (x.id === b.id ? b : x))))
  data.saveChanges.mockImplementation(async (changes: Change[]) => {
    saved = applyChanges(saved, changes)
    for (const c of changes) if (c.table === 'books') kept = kept.map((x) => (x.id === c.after.id ? { ...c.after, page: x.page + c.after.page - c.before.page } : x))
    return 0
  })
}

test('pages move the only open book, and undo brings the book back too', async () => {
  withBooks(book())
  ai.interpret.mockResolvedValue({ heard: 'x', question: null, actions: [{ type: 'add_pages', pages: 20, bookId: 'b' }] })
  const user = await open()
  const reading = within(screen.getByRole('region', { name: 'Reading' }))
  expect(await reading.findByText('Page 40 of 300')).toBeInTheDocument()
  await user.type(screen.getByRole('textbox', { name: 'Or type it here' }), 'li 20 páginas{Enter}')
  expect(ai.interpret.mock.lastCall![3]).toEqual([book()])
  expect(await reading.findByText('Page 60 of 300')).toBeInTheDocument()
  expect(within(screen.getByRole('list', { name: 'Where it went' })).getByText('Page 60 of 300')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await reading.findByText('Page 40 of 300')).toBeInTheDocument()
  expect(saved.extras.pages).toBe(0)
  // The + of the block does the same.
  reading.getByRole('button', { name: 'One more page' }).focus()
  await user.keyboard('{Enter}')
  expect(await reading.findByText('Page 41 of 300')).toBeInTheDocument()
})

test('the page typed in the book counts for today, and the last one offers Finished without forcing it', async () => {
  withBooks(book({ page: 280 }))
  const user = await open()
  const reading = within(screen.getByRole('region', { name: 'Reading' }))
  await user.click(await reading.findByRole('button', { name: 'Open Duna' }))
  const sheet = within(screen.getByRole('dialog', { name: 'Edit book' }))
  await user.clear(sheet.getByLabelText('Page I’m on'))
  await user.type(sheet.getByLabelText('Page I’m on'), '999')
  await user.click(sheet.getByRole('button', { name: 'Save book' }))
  expect(await reading.findByText('Page 300 of 300')).toBeInTheDocument()
  expect(saved.extras.pages).toBe(20)
  await user.click(reading.getByRole('button', { name: 'Finished it?' }))
  await waitFor(() => expect(reading.queryByRole('button', { name: 'Open Duna' })).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await reading.findByRole('button', { name: 'Finished it?' })).toBeInTheDocument()
})

test('a book goes on the shelf without counting pages for today', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Start a shelf' }))
  await user.click(screen.getByRole('button', { name: 'Add a book' }))
  const sheet = within(screen.getByRole('dialog', { name: 'New book' }))
  await user.type(sheet.getByLabelText('Title'), 'Dom Casmurro')
  await user.type(sheet.getByLabelText('Pages in all'), '200')
  await user.clear(sheet.getByLabelText('Page I’m on'))
  await user.type(sheet.getByLabelText('Page I’m on'), '35')
  await user.click(sheet.getByRole('button', { name: 'Add book' }))
  expect(within(screen.getByRole('dialog', { name: 'My shelf' })).getByRole('button', { name: 'Open Dom Casmurro' })).toBeInTheDocument()
  await waitFor(() => expect(shelf.saveBook).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dom Casmurro', pages: 200, page: 35, shelf: 'reading' })))
  expect(saved.extras.pages).toBe(0)
})

test('a goal puts its step in the day once', async () => {
  own.loadGoals.mockResolvedValue([goal({ step: 'Calçar o tênis', why: 'x', ifText: 'a', thenText: 'b' }), goal({ id: 'done', title: 'Old one', doneOn: DAY })])
  const user = await open()
  const goals = within(screen.getByRole('region', { name: 'Goals' }))
  await user.click(await goals.findByRole('button', { name: 'Put it in my day' }))
  await waitFor(() => expect(saved.tasks.at(-1)).toMatchObject({ title: 'Calçar o tênis', goalId: 'g', date: DAY }))
  expect(goals.queryByRole('button', { name: 'Put it in my day' })).toBeNull()
  expect(goals.queryByText('Old one')).toBeNull()
  await user.click(goals.getByRole('checkbox', { name: /Calçar o tênis/ }))
  expect(await goals.findByText('1 step taken')).toBeInTheDocument()
})

test('removing a book asks first', async () => {
  withBooks(book())
  shelf.removeBook.mockReset().mockResolvedValue(undefined)
  const user = await open()
  await user.click(await screen.findByRole('button', { name: 'Open Duna' }))
  await user.click(screen.getByRole('button', { name: 'Remove book' }))
  expect(shelf.removeBook).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Remove it' }))
  await waitFor(() => expect(shelf.removeBook).toHaveBeenCalledWith('b'))
})

test('a lighter day from the cycle can be undone, and nothing about the cycle leaves the device', async () => {
  const fetched = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network here'))
  localStorage.setItem('last-user', '"u1"')
  localStorage.setItem('cycle:u1', JSON.stringify({ start: DAY, length: 28, period: 5, energy: { [DAY]: 'Low' } }))
  for (let i = 0; i < 4; i++) saved.tasks.push(task({ id: `small-${i}`, title: `Small ${i}`, durationMin: 5 }))
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Make today lighter' }))
  await waitFor(() => expect(saved.log.minimum).toBe(true))
  expect(screen.queryByRole('button', { name: 'Make today lighter' })).toBeNull()
  // The fixed one stays, and three small things.
  expect(saved.tasks.filter((t) => t.date === DAY)).toHaveLength(4)
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(saved.log.minimum).toBe(false))
  expect(screen.getByRole('button', { name: 'Make today lighter' })).toBeInTheDocument()

  const sent = JSON.stringify([data.saveChanges.mock.calls, own.saveSettings.mock.calls, own.saveItem.mock.calls, ai.interpret.mock.calls, fetched.mock.calls])
  expect(sent).not.toMatch(/cycle|period|energy|"Low"/i)
})
