import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { DataError } from '../data/errors'
import { at, item } from '../test/make'

const own = vi.hoisted(() => ({ loadItems: vi.fn(), saveItem: vi.fn(), tickItem: vi.fn(), removeItem: vi.fn() }))
vi.mock('../data/blocks', () => own)
const ai = vi.hoisted(() => ({ interpret: vi.fn() }))
vi.mock('../data/interpret', () => ({ ...ai, InterpretError: class extends Error {}, interpretProblem: (r: string) => r }))
vi.mock('../voice/record', () => ({ startRecording: async () => ({ stop: async () => new Blob(['x']), cancel() {} }) }))
vi.mock('../data/useNow', () => ({ useNow: () => at('13:00') }))
import { Notes } from './Notes'

const eggs = item({ id: 'eggs', list: 'Groceries', title: 'Ovos', updatedAt: '2026-12-27T15:00:00Z' })
const milk = item({ id: 'milk', list: 'Groceries', title: 'Leite', done: true, updatedAt: '2026-12-20T10:00:00Z' })
const film = item({ id: 'film', list: 'Ideas', title: 'Gravar um vídeo', details: 'sobre o robô', updatedAt: '2026-12-28T12:00:00Z' })

beforeEach(() => {
  own.loadItems.mockReset().mockResolvedValue([eggs, milk, film])
  own.saveItem.mockReset().mockResolvedValue('2026-12-28T16:00:00Z')
  own.tickItem.mockReset().mockResolvedValue('2026-12-28T16:00:00Z')
  own.removeItem.mockReset().mockResolvedValue(undefined)
})
async function open() {
  render(<Notes />)
  await screen.findByRole('button', { name: 'Open Ovos' })
  return userEvent.setup()
}
const sheet = (name: string) => within(screen.getByRole('dialog', { name }))

test('All groups by folder with counts, and a folder opens on its own', async () => {
  const user = await open()
  expect(screen.getByRole('button', { name: 'All 2' })).toHaveAttribute('aria-pressed', 'true')
  const groceries = within(screen.getByRole('region', { name: 'Groceries' }))
  expect(groceries.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual(['Ovos', 'Leite'])
  expect(screen.queryByRole('region', { name: 'Home' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ideas 1' }))
  expect(screen.queryByRole('region', { name: 'Groceries' })).toBeNull()
  expect(screen.getByText('sobre o robô')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Home 0' }))
  expect(screen.getByText('Nothing in Home yet.')).toBeInTheDocument()
})

test('Recent shows the latest first, with where and when', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Recent' }))
  const list = within(screen.getByRole('list', { name: 'Recent notes' }))
  expect(list.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual(['Gravar um vídeo', 'Ovos', 'Leite'])
  expect(list.getByText('Ideas, Today')).toBeInTheDocument()
  expect(list.getByText('Groceries, Yesterday')).toBeInTheDocument()
})

test('ticking saves only the tick', async () => {
  const user = await open()
  await user.click(screen.getByRole('checkbox', { name: 'Ovos' }))
  expect(screen.getByRole('checkbox', { name: 'Ovos' })).toBeChecked()
  await waitFor(() => expect(own.tickItem).toHaveBeenCalledWith('eggs', true))
  own.tickItem.mockRejectedValue(new DataError('offline', 'x'))
  await user.click(screen.getByRole('checkbox', { name: 'Gravar um vídeo' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('You’re offline')
  expect(screen.getByRole('checkbox', { name: 'Gravar um vídeo' })).not.toBeChecked()
})

test('a new note keeps the folder being seen, or makes a new one', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Ideas 1' }))
  await user.click(screen.getByRole('button', { name: 'New note' }))
  await user.type(sheet('New note').getByLabelText('Note'), 'Podcast')
  await user.type(sheet('New note').getByLabelText('Details'), 'com a Ana')
  await user.click(sheet('New note').getByRole('button', { name: 'Save note' }))
  await waitFor(() => expect(own.saveItem.mock.lastCall![0]).toMatchObject({ list: 'Ideas', title: 'Podcast', details: 'com a Ana' }))
  await user.click(screen.getByRole('button', { name: 'New note' }))
  await user.type(sheet('New note').getByLabelText('Note'), 'Passaporte')
  await user.click(sheet('New note').getByRole('button', { name: 'New folder' }))
  await user.type(sheet('New note').getByLabelText('Name of the folder'), 'Viagem')
  await user.click(sheet('New note').getByRole('button', { name: 'Save note' }))
  expect(await screen.findByRole('region', { name: 'Viagem' })).toHaveTextContent('Passaporte')
})

test('speaking fills the title', async () => {
  ai.interpret.mockResolvedValue({ heard: 'Comprar pilhas.', actions: [], question: null })
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'New note' }))
  await user.click(sheet('New note').getByRole('button', { name: 'Speak the note' }))
  await user.click(await sheet('New note').findByRole('button', { name: 'Stop listening' }))
  await waitFor(() => expect(sheet('New note').getByLabelText('Note')).toHaveValue('Comprar pilhas'))
})

test('a note changed elsewhere keeps both versions', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Open Ovos' }))
  await user.type(sheet('Edit note').getByLabelText('Details'), 'uma dúzia')
  own.saveItem.mockRejectedValueOnce(new DataError('conflict', 'x'))
  own.loadItems.mockResolvedValue([{ ...eggs, title: 'Ovos caipiras' }, { ...eggs, id: 'copy', details: 'uma dúzia' }])
  await user.click(sheet('Edit note').getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByText(/both versions are here/)).toBeInTheDocument()
  expect(own.saveItem.mock.calls[0][1]).toBe(eggs.updatedAt)
  expect(own.saveItem.mock.calls[1]).toHaveLength(1)
  expect(own.saveItem.mock.calls[1][0].id).not.toBe('eggs')
  expect(screen.getByRole('button', { name: 'Open Ovos caipiras' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Open Ovos' })).toBeInTheDocument()
})

test('closing with text asks before losing it', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'New note' }))
  await user.click(sheet('New note').getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'New note' }))
  await user.type(sheet('New note').getByLabelText('Note'), 'Podcast')
  await user.click(sheet('New note').getByRole('button', { name: 'Close' }))
  expect(sheet('New note').getByRole('alert')).toHaveTextContent('isn’t saved yet')
  // Escape too.
  await user.type(sheet('New note').getByLabelText('Note'), 's')
  const escape = new Event('cancel', { cancelable: true })
  fireEvent(screen.getByRole('dialog'), escape)
  expect(escape.defaultPrevented).toBe(true)
  await user.click(sheet('New note').getByRole('button', { name: 'Save it' }))
  await waitFor(() => expect(own.saveItem.mock.lastCall![0]).toMatchObject({ title: 'Podcasts' }))
})

test('delete offers Undo', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Open Gravar um vídeo' }))
  await user.click(sheet('Edit note').getByRole('button', { name: 'Delete note' }))
  await waitFor(() => expect(own.removeItem).toHaveBeenCalledWith('film'))
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(own.saveItem).toHaveBeenCalledWith(film))
  expect(screen.getByRole('button', { name: 'Open Gravar um vídeo' })).toBeInTheDocument()
})

test('without connection it says so', async () => {
  own.loadItems.mockRejectedValue(new DataError('offline', 'x'))
  render(<Notes />)
  expect(await screen.findByText(/need a connection/)).toBeInTheDocument()
})
