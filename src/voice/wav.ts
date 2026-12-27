const RATE = 16_000

/** Averages the samples that fall into each output sample, which also softens what 16 kHz can't hold. */
function resample(samples: Float32Array, from: number): Float32Array {
  if (from === RATE) return samples
  const step = from / RATE
  const out = new Float32Array(Math.round(samples.length / step))
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * step)
    const end = Math.max(start + 1, Math.min(samples.length, Math.floor((i + 1) * step)))
    let sum = 0
    for (let j = start; j < end; j++) sum += samples[j]
    out[i] = sum / (end - start)
  }
  return out
}

/** A 16 kHz, mono, 16-bit WAV: small, and read by Gemini whatever the phone recorded in. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const sound = resample(samples, sampleRate)
  const view = new DataView(new ArrayBuffer(44 + sound.length * 2))
  const word = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  word(0, 'RIFF')
  view.setUint32(4, 36 + sound.length * 2, true)
  word(8, 'WAVE')
  word(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  word(36, 'data')
  view.setUint32(40, sound.length * 2, true)
  sound.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true))
  return new Blob([view.buffer as ArrayBuffer], { type: 'audio/wav' })
}
