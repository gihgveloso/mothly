import { expect, test } from 'vitest'
import { DAY, NEXT, extras, log, task } from '../test/make'
import { landed } from './landed'

const gym = task({ id: 'g', title: 'Gym', time: '07:00' })

test('says where each entry landed', () => {
  expect(
    landed(
      [
        { table: 'tasks', before: task({ id: 'm', title: 'Remédios' }), after: task({ id: 'm', title: 'Remédios', done: true }) },
        { table: 'day_logs', before: log({ waterGlasses: 1 }), after: log({ waterGlasses: 3 }) },
        { table: 'tasks', before: gym, after: { ...gym, time: '18:00' } },
        { table: 'tasks', before: null, after: task({ id: 'c', title: 'Call mum', date: NEXT }) },
        { table: 'tasks', before: null, after: task({ id: 'd', title: 'Dentist', date: '2027-01-08', time: '15:00' }) },
        { table: 'tasks', before: null, after: task({ id: 'a', title: 'Antibiótico', done: true }) },
        { table: 'tasks', before: gym, after: null },
        { table: 'day_extras', before: extras({ pages: 12 }), after: extras({ pages: 32, steps: 5000 }) },
        { table: 'list_items', before: null, after: { id: 'l', list: 'Groceries', title: 'Leite', done: false, details: '', updatedAt: '' } },
        { table: 'day_logs', before: log(), after: log({ sleepMin: 450, mood: 'partly', minimum: true }) },
      ],
      DAY,
    ),
  ).toEqual([
    { what: 'Remédios', where: 'Done' },
    { what: 'Water', where: '3 glasses so far' },
    { what: 'Gym', where: 'Today at 18:00' },
    { what: 'Call mum', where: 'Tomorrow, any time' },
    { what: 'Dentist', where: 'Friday, 8 January at 15:00' },
    { what: 'Antibiótico', where: 'Done' },
    { what: 'Gym', where: 'Off today’s list' },
    { what: 'Reading', where: '32 pages today' },
    { what: 'Steps', where: '5,000 today' },
    { what: 'Leite', where: 'In Groceries' },
    { what: 'Sleep', where: '7 h 30 min' },
    { what: 'Weather inside', where: 'Partly sunny' },
    { what: 'Minimum day', where: 'On' },
  ])
})
