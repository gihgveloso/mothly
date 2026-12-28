import { encodeWav } from './wav'

const LIMIT = 60_000
const SHORTEST = 0.4

export type RecordingProblem = 'denied' | 'insecure' | 'unavailable' | 'empty'

export class RecordingError extends Error {
  readonly reason: RecordingProblem
  constructor(reason: RecordingProblem) {
    super(reason)
    this.reason = reason
  }
}

export interface Recording {
  /** Ends the recording and gives it back as a WAV. */
  stop(): Promise<Blob>
  /** Ends the recording and throws it away. */
  cancel(): void
}

async function toWav(recorded: Blob): Promise<Blob> {
  const context = new OfflineAudioContext(1, 1, 48_000)
  const audio = await context.decodeAudioData(await recorded.arrayBuffer()).catch(() => {
    throw new RecordingError('empty')
  })
  if (audio.duration < SHORTEST) throw new RecordingError('empty')
  const mono = new Float32Array(audio.length)
  for (let c = 0; c < audio.numberOfChannels; c++) {
    audio.getChannelData(c).forEach((s, i) => (mono[i] += s / audio.numberOfChannels))
  }
  return encodeWav(mono, audio.sampleRate)
}

/** Records for up to a minute. `onTimeUp` runs when the minute ends, and `stop()` then gives the recording. */
export async function startRecording(onTimeUp: () => void): Promise<Recording> {
  // Browsers only offer the microphone on https (or on the computer itself).
  if (!navigator.mediaDevices && !globalThis.isSecureContext) throw new RecordingError('insecure')
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  } catch (error) {
    throw new RecordingError((error as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'unavailable')
  }
  const release = () => stream.getTracks().forEach((track) => track.stop())

  let recorder: MediaRecorder
  const parts: Blob[] = []
  try {
    recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (event) => parts.push(event.data)
    recorder.start()
  } catch {
    release()
    throw new RecordingError('unavailable')
  }
  const ended = new Promise<void>((resolve) => (recorder.onstop = () => resolve()))
  // Only after the recorder has handed over the last piece.
  void ended.then(release)

  let open = true
  function end() {
    if (!open) return
    open = false
    clearTimeout(timer)
    if (recorder.state !== 'inactive') recorder.stop()
  }
  const timer = setTimeout(() => {
    end()
    onTimeUp()
  }, LIMIT)

  return {
    async stop() {
      end()
      await ended
      return toWav(new Blob(parts, { type: recorder.mimeType }))
    },
    cancel: end,
  }
}
