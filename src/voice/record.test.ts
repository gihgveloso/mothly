import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startRecording } from './record'

const stopTrack = vi.fn()
const getUserMedia = vi.fn()
let seconds = 2

class FakeRecorder {
  state = 'inactive'
  ondataavailable: (e: { data: Blob }) => void = () => {}
  onstop: () => void = () => {}
  start() { this.state = 'recording' }
  stop() {
    this.state = 'inactive'
    this.ondataavailable({ data: new Blob(['sound']) })
    queueMicrotask(() => this.onstop())
  }
}
class FakeContext {
  async decodeAudioData() {
    const length = seconds * 48000
    return { sampleRate: 48000, length, duration: seconds, numberOfChannels: 2, getChannelData: () => new Float32Array(length) }
  }
}

beforeEach(() => {
  seconds = 2
  stopTrack.mockReset()
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] })
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('OfflineAudioContext', FakeContext)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('gives back a 16 kHz WAV and lets go of the microphone', async () => {
  const recording = await startRecording(() => {})
  const wav = await recording.stop()
  expect(wav.size).toBe(44 + 2 * 2 * 16000)
  expect(stopTrack).toHaveBeenCalledOnce()
})

test('stops at 60 s', async () => {
  vi.useFakeTimers()
  const timeUp = vi.fn()
  const recording = await startRecording(timeUp)
  await vi.advanceTimersByTimeAsync(59_000)
  expect(timeUp).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1_000)
  expect(timeUp).toHaveBeenCalledOnce()
  expect(stopTrack).toHaveBeenCalledOnce()
  expect((await recording.stop()).type).toBe('audio/wav')
})

test('cancelling lets go of the microphone without calling back', async () => {
  vi.useFakeTimers()
  const timeUp = vi.fn()
  const recording = await startRecording(timeUp)
  recording.cancel()
  await vi.advanceTimersByTimeAsync(61_000)
  expect(stopTrack).toHaveBeenCalledOnce()
  expect(timeUp).not.toHaveBeenCalled()
})

test('says why it could not record', async () => {
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotAllowedError'))
  await expect(startRecording(() => {})).rejects.toMatchObject({ reason: 'denied' })
  getUserMedia.mockRejectedValue(new DOMException('no', 'NotFoundError'))
  await expect(startRecording(() => {})).rejects.toMatchObject({ reason: 'unavailable' })
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] })
  seconds = 0.1
  await expect((await startRecording(() => {})).stop()).rejects.toMatchObject({ reason: 'empty' })
})

test('says so when the address is not secure, where browsers hide the microphone', async () => {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
  vi.stubGlobal('isSecureContext', false)
  await expect(startRecording(() => {})).rejects.toMatchObject({ reason: 'insecure' })
})
