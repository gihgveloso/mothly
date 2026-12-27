// @vitest-environment node
import { expect, test } from 'vitest'
import { encodeWav } from './wav'

const read = async (blob: Blob) => new DataView(await blob.arrayBuffer())
const word = (v: DataView, at: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => v.getUint8(at + i)))

test('header says RIFF/WAVE 16000 mono', async () => {
  const blob = encodeWav(new Float32Array(1600), 16000)
  const v = await read(blob)
  expect(blob.type).toBe('audio/wav')
  expect([word(v, 0), word(v, 8), word(v, 12), word(v, 36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data'])
  expect(v.getUint16(20, true)).toBe(1) // PCM
  expect(v.getUint16(22, true)).toBe(1) // mono
  expect(v.getUint32(24, true)).toBe(16000)
  expect(v.getUint32(28, true)).toBe(32000)
  expect(v.getUint16(34, true)).toBe(16)
  expect(v.getUint32(4, true)).toBe(blob.size - 8)
  expect(v.getUint32(40, true)).toBe(3200)
})

test('resamples 48000 to 16000 and keeps the tone', async () => {
  const hz = 440
  const second = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48000))
  const v = await read(encodeWav(second, 48000))
  expect(v.getUint32(40, true)).toBe(32000)
  let crossings = 0
  for (let i = 1; i < 16000; i++) {
    if (v.getInt16(44 + 2 * (i - 1), true) < 0 && v.getInt16(44 + 2 * i, true) >= 0) crossings++
  }
  expect(Math.abs(crossings - hz)).toBeLessThanOrEqual(1)
})

test('handles 44100, and loud samples do not wrap around', async () => {
  const v = await read(encodeWav(new Float32Array(44100).fill(1.7), 44100))
  expect(v.getUint32(40, true)).toBe(32000)
  expect(v.getInt16(44, true)).toBe(32767)
})
