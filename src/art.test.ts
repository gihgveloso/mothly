import { expect, test } from 'vitest'
import { artFor } from './art'

test('each mascot uses its own picture', () => {
  expect(artFor('mariposa', 'humor-sunny')).toContain('mariposa/humor-sunny')
  expect(artFor('nuvem', 'humor-sunny')).toContain('nuvem/humor-sunny')
})

test('a picture that does not exist yet falls back to the mascot itself', () => {
  expect(artFor('mariposa', 'not-drawn-yet')).toContain('mariposa/mascote')
})
