import { expect, test } from 'vitest'
import { art } from './art'

test('each scene has its picture, and one not drawn yet falls back to the mascot', () => {
  expect(art('dia-vazio')).toContain('mariposa/dia-vazio')
  expect(art('not-drawn-yet')).toContain('mariposa/mascote')
})
