import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { applyChanges } from '../core/apply'
import type { DayState } from '../core/types'
import { DAY, day, task } from '../test/make'

const data = vi.hoisted(() => ({ interpret: vi.fn(), loadInbox: vi.fn(), addToInbox: vi.fn(), removeFromInbox: vi.fn() }))
vi.mock('../data/interpret', async (original) => ({ ...(await original<object>()), interpret: data.interpret }))
vi.mock('../data/inbox', () => data)
vi.mock('../data/supabase', () => ({ supabase: {} }))
const voice = vi.hoisted(() => ({ startRecording: vi.fn(), stop: vi.fn(), cancel: vi.fn() }))
vi.mock('../voice/record', async (original) => ({ ...(await original<object>()), startRecording: voice.startRecording }))
import { RecordingError } from '../voice/record'
import { InterpretError } from '../data/interpret'
import { TellMeYourDay } from './TellMeYourDay'

const start = day([task({ id: 'meds', title: 'Remédios', time: '08:00' }), task({ id: 'gym', title: 'Gym', time: '07:00' })])
const actions = [
  { type: 'complete_task', taskId: 'meds' },
  { type: 'add_water', glasses: 2 },
  { type: 'move_task', taskId: 'gym', date: DAY, time: '18:00' },
]
let latest: DayState
const onItems = vi.fn()
const wav = new Blob(['wav'], { type: 'audio/wav' })

function Host() {
  const [state, setState] = useState(start)
  latest = state
  return (
    <TellMeYourDay
      state={state}
      lists={['Inbox', 'Groceries']}
      onItems={onItems}
      commit={async (input) => {
        const changes = typeof input === 'function' ? input(latest) : input
        setState(applyChanges(latest, changes))
        return changes
      }}
    />
  )
}

beforeEach(() => {
  onItems.mockReset()
  data.interpret.mockReset().mockResolvedValue({ heard: 'x', actions, question: null })
  data.loadInbox.mockReset().mockResolvedValue([])
  data.addToInbox.mockReset().mockImplementation(async (text: string) => ({ id: 'i1', text }))
  voice.stop.mockReset().mockResolvedValue(wav)
  voice.cancel.mockReset()
  voice.startRecording.mockReset().mockResolvedValue({ stop: voice.stop, cancel: voice.cancel })
  data.removeFromInbox.mockReset().mockResolvedValue(undefined)
})

const box = () => screen.getByRole('textbox', { name: 'Or type it here' })
async function tell(text: string) {
  const user = userEvent.setup()
  render(<Host />)
  await user.type(box(), text)
  await user.click(screen.getByRole('button', { name: 'Send' }))
  return user
}

test('shows where each entry landed with Undo', async () => {
  const user = await tell('tomei meus remédios, dois copos de água e academia às 6')
  const list = await screen.findByRole('list', { name: 'Where it went' })
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    'Remédios Done', 'Water 2 glasses so far', 'Gym Today at 18:00',
  ])
  expect(box()).toHaveValue('')
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(latest).toEqual(start))
  expect(screen.queryByRole('list', { name: 'Where it went' })).toBeNull()
})

test('pages and a list item show where they landed, and the lists are read again', async () => {
  data.interpret.mockResolvedValue({
    heard: 'x', question: null,
    actions: [{ type: 'add_pages', pages: 20 }, { type: 'add_item', list: 'Groceries', title: 'Leite' }],
  })
  const user = await tell('li 20 páginas e põe leite na lista')
  const list = await screen.findByRole('list', { name: 'Where it went' })
  expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Reading 20 pages today', 'Leite In Groceries'])
  expect(latest.extras.pages).toBe(20)
  expect(onItems).toHaveBeenCalledOnce()
  expect(data.interpret.mock.calls[0][2]).toEqual(['Inbox', 'Groceries'])
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(latest).toEqual(start))
  expect(onItems).toHaveBeenCalledTimes(2)
})

test('double submit sends once', async () => {
  let finish = (_: unknown) => {}
  data.interpret.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const user = userEvent.setup()
  render(<Host />)
  await user.type(box(), 'two waters')
  await user.dblClick(screen.getByRole('button', { name: 'Send' }))
  await user.type(box(), '{Enter}')
  finish({ heard: 'x', actions: [{ type: 'add_water', glasses: 2 }], question: null })
  await waitFor(() => expect(latest.log.waterGlasses).toBe(2))
  expect(data.interpret).toHaveBeenCalledOnce()
})

test('question is shown and nothing changes, and the answer goes with the original sentence', async () => {
  data.interpret.mockResolvedValueOnce({ heard: 'move it to 7', actions: [], question: 'Which one should I move?' })
  const user = await tell('move it to 7')
  expect(await screen.findByText('Which one should I move?')).toBeInTheDocument()
  expect(latest).toEqual(start)
  await user.type(box(), 'the gym')
  await user.click(screen.getByRole('button', { name: 'Send' }))
  await screen.findByRole('list', { name: 'Where it went' })
  const { text } = data.interpret.mock.calls[1][0]
  expect(text).toMatch(/move it to 7[^]*Which one should I move\?[^]*the gym/)
})

test('AI failure saves text to inbox and keeps it on screen', async () => {
  data.interpret.mockRejectedValue(new InterpretError('ai_unavailable'))
  const user = await tell('gym at 6')
  expect(await screen.findByRole('alert')).toHaveTextContent('Your sentence is saved')
  expect(box()).toHaveValue('gym at 6')
  expect(data.addToInbox).toHaveBeenCalledWith('gym at 6')

  await user.click(screen.getByRole('button', { name: 'Send' }))
  await waitFor(() => expect(data.interpret).toHaveBeenCalledTimes(2))
  expect(data.addToInbox).toHaveBeenCalledOnce() // the same sentence is not saved twice
})

test('a saved sentence can be sent again or deleted', async () => {
  data.loadInbox.mockResolvedValue([{ id: 'a', text: 'two waters' }, { id: 'b', text: 'old one' }])
  const user = userEvent.setup()
  render(<Host />)
  const saved = await screen.findByRole('list', { name: 'Saved for later' })
  const [first, second] = within(saved).getAllByRole('listitem')
  await user.click(within(second).getByRole('button', { name: 'Delete' }))
  expect(data.removeFromInbox).toHaveBeenCalledWith('b')
  await user.click(within(first).getByRole('button', { name: 'Send again' }))
  await screen.findByRole('list', { name: 'Where it went' })
  expect(data.interpret.mock.calls[0][0]).toEqual({ text: 'two waters' })
  await waitFor(() => expect(data.removeFromInbox).toHaveBeenCalledWith('a'))
  expect(screen.queryByRole('list', { name: 'Saved for later' })).toBeNull()
})

test('offline keeps the sentence without saving it', async () => {
  data.interpret.mockRejectedValue(new InterpretError('offline'))
  await tell('gym at 6')
  expect(await screen.findByRole('alert')).toHaveTextContent('You’re offline')
  expect(box()).toHaveValue('gym at 6')
  expect(data.addToInbox).not.toHaveBeenCalled()
})

test('an example fills the box', async () => {
  const user = userEvent.setup()
  render(<Host />)
  const examples = within(screen.getByRole('group', { name: 'Examples' })).getAllByRole('button')
  expect(examples).toHaveLength(3)
  await user.click(examples[0])
  expect(box()).toHaveValue(examples[0].textContent)
})

async function speak() {
  const user = userEvent.setup()
  const view = render(<Host />)
  await user.click(screen.getByRole('button', { name: 'Speak' }))
  return { user, ...view }
}

test('speaking shows what was heard and where it went', async () => {
  data.interpret.mockResolvedValue({ heard: 'tomei meus remédios', actions: actions.slice(0, 1), question: null })
  const { user } = await speak()
  await user.click(await screen.findByRole('button', { name: 'Stop and send' }))
  expect(await screen.findByText('“tomei meus remédios”')).toBeInTheDocument()
  expect(data.interpret).toHaveBeenCalledWith({ audio: wav }, start, ['Inbox', 'Groceries'], [])
  expect(screen.getByRole('button', { name: 'Speak' })).toBeInTheDocument()
})

test('permission denied shows the text field with a message', async () => {
  voice.startRecording.mockRejectedValue(new RecordingError('denied'))
  await speak()
  expect(await screen.findByRole('alert')).toHaveTextContent('The microphone is blocked. Type here instead')
  expect(box()).toHaveFocus()
})

test('AI failure keeps the recording to try again', async () => {
  data.interpret.mockRejectedValueOnce(new InterpretError('ai_unavailable'))
  const { user } = await speak()
  await user.click(await screen.findByRole('button', { name: 'Stop and send' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Your recording is still here')
  expect(data.addToInbox).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  await screen.findByRole('list', { name: 'Where it went' })
  expect(data.interpret.mock.calls[1][0]).toEqual({ audio: wav })
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

test('a spoken answer goes with the question', async () => {
  data.interpret.mockResolvedValueOnce({ heard: 'muda pra 7', actions: [], question: 'Which one?' })
  const { user } = await speak()
  await user.click(await screen.findByRole('button', { name: 'Stop and send' }))
  await screen.findByText('Which one?')
  await user.click(screen.getByRole('button', { name: 'Speak' }))
  await user.click(await screen.findByRole('button', { name: 'Stop and send' }))
  await screen.findByRole('list', { name: 'Where it went' })
  const [input] = data.interpret.mock.calls[1]
  expect(input.audio).toBe(wav)
  expect(input.text).toMatch(/muda pra 7[^]*Which one\?/)
})

test('the minute limit sends what was said', async () => {
  await speak()
  await screen.findByRole('button', { name: 'Stop and send' })
  act(() => voice.startRecording.mock.calls[0][0]())
  await screen.findByRole('list', { name: 'Where it went' })
  expect(data.interpret).toHaveBeenCalledOnce()
})

test('cancelling, or leaving the screen, turns the microphone off and sends nothing', async () => {
  const { user, unmount } = await speak()
  await user.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(voice.cancel).toHaveBeenCalledOnce()
  await user.click(screen.getByRole('button', { name: 'Speak' }))
  await screen.findByRole('button', { name: 'Stop and send' })
  unmount()
  expect(voice.cancel).toHaveBeenCalledTimes(2)
  expect(data.interpret).not.toHaveBeenCalled()
})
