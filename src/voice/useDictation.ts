import { useEffect, useRef, useState } from 'react'
import { localDate } from '../core/date'
import { noExtras, type DayState } from '../core/types'
import { InterpretError, interpret, interpretProblem } from '../data/interpret'
import { startRecording, type Recording } from './record'

/** Only the words matter here, so the day stays out of it. */
const nothing = (date: string): DayState => ({ date, tasks: [], log: { date, waterGlasses: 0, sleepMin: null, mood: null, minimum: false }, extras: noExtras(date) })

/** A microphone that fills a field. One tap starts it, another one stops it. */
export function useDictation(onHeard: (words: string) => void) {
  const [mic, setMic] = useState<'off' | 'on' | 'reading'>('off')
  const [problem, setProblem] = useState('')
  const recording = useRef<Recording | null>(null)
  const heardBy = useRef(onHeard)
  heardBy.current = onHeard

  useEffect(() => () => recording.current?.cancel(), [])

  async function speak() {
    setProblem('')
    try {
      if (mic === 'on') return await stop()
      recording.current = await startRecording(() => void stop())
      setMic('on')
    } catch {
      setMic('off')
      setProblem('The microphone didn’t start. You can type here instead.')
    }
  }
  async function stop() {
    const current = recording.current
    recording.current = null
    if (!current) return
    setMic('reading')
    try {
      const { heard } = await interpret({ audio: await current.stop() }, nothing(localDate(new Date())))
      heardBy.current(heard.trim().replace(/[.!]+$/, ''))
    } catch (error) {
      setProblem(error instanceof InterpretError ? interpretProblem(error.reason, true).replace('Your recording is still here', 'You can type it') : 'That was too short to hear. Try once more.')
    } finally {
      setMic('off')
    }
  }
  return { mic, speak, problem }
}
