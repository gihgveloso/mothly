import { expect, test } from 'vitest'
import { at, task } from '../test/make'
import { groupTasks, nextTask } from './timeline'

test('groups Morning/Afternoon/Evening', () => {
  const groups = groupTasks([
    task({ id: 'eve', time: '18:00' }), task({ id: 'any' }), task({ id: 'noon', time: '12:00' }),
    task({ id: 'late', time: '11:59' }), task({ id: 'early', time: '00:00' }), task({ id: 'aft', time: '17:59' }),
  ])
  expect(groups.map((g) => [g.name, g.tasks.map((t) => t.id)])).toEqual([
    ['Morning', ['early', 'late']], ['Afternoon', ['noon', 'aft']], ['Evening', ['eve']], ['Any time', ['any']],
  ])
})

test('empty parts of the day are left out', () => {
  expect(groupTasks([task({ id: 'a', time: '09:00' })]).map((g) => g.name)).toEqual(['Morning'])
})

test('next is what is happening or coming, then anything without a time', () => {
  const past = task({ id: 'past', time: '08:00' })
  const now = task({ id: 'now', time: '12:45', durationMin: 30 })
  const soon = task({ id: 'soon', time: '15:00' })
  const any = task({ id: 'any' })
  expect(nextTask([any, soon, now, past], at('13:00'))?.id).toBe('now')
  expect(nextTask([any, soon, { ...now, done: true }, past], at('13:00'))?.id).toBe('soon')
  expect(nextTask([past, any], at('13:00'))?.id).toBe('any')
  expect(nextTask([past], at('13:00'))).toBeNull()
})
