import { useRef, useState, type ChangeEvent } from 'react'
import { addDays } from '../core/date'
import type { Calendar } from '../core/ics'
import type { Change, Life } from '../core/types'
import { count, dayAndMonth } from '../core/words'
import { loadImported } from '../data/calendar'
import { saveProblem } from '../data/errors'
import { Icon } from './Icon'
import { LifePicker } from './LifePicker'
import { Sheet } from './Sheet'

const BIGGEST = 5 * 1024 * 1024

export function ImportSheet({ today, onImport, onClose }: { today: string; onImport(changes: Change[]): Promise<void>; onClose(): void }) {
  const [calendar, setCalendar] = useState<Calendar | null>(null)
  const [life, setLife] = useState<Life | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [same, setSame] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    if (!chosen) return
    setProblem('')
    setCalendar(null)
    setSame(false)
    try {
      if (chosen.size > BIGGEST) throw new Error('too big')
      // Only fetched by whoever imports something.
      const { readIcs } = await import('../core/ics')
      setCalendar(readIcs(await chosen.text(), today, addDays(today, 365), () => crypto.randomUUID()))
    } catch {
      setProblem('That file couldn’t be read. Choose the .ics file that your other calendar exports.')
    }
  }

  async function bring() {
    if (!calendar || busy) return
    setBusy(true)
    setProblem('')
    try {
      const { planImport } = await import('../core/ics')
      const changes = planImport(await loadImported(today), calendar.tasks, life)
      if (!changes.length) return setSame(true)
      await onImport(changes)
      onClose()
    } catch (error) {
      setProblem(saveProblem(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Import a calendar" onClose={onClose}>
      <p className="soft">Export it from Google, Apple, Outlook or your university as an .ics file, then choose it here. The next twelve months come in.</p>
      <input ref={file} type="file" accept=".ics,text/calendar" className="hidden" aria-label="Calendar file" onChange={pick} />
      <button type="button" className="secondary" onClick={() => file.current?.click()}>
        <Icon name="Import" /> {calendar ? 'Choose another file' : 'Choose the file'}
      </button>
      {calendar && calendar.tasks.length === 0 && <p className="notice">There’s nothing ahead in this file.</p>}
      {calendar && calendar.tasks.length > 0 && (
        <>
          <p role="status">
            <b>{count(calendar.tasks.length, 'event')}</b>
            {calendar.left > 0 && `, ${calendar.left} left out`}
          </p>
          <ul className="preview">
            {calendar.tasks.slice(0, 5).map((t) => (
              <li key={t.id}>
                <span>{t.title}</span>
                <small className="soft">{`${dayAndMonth(t.date)}${t.time ? `, ${t.time}` : ''}`}</small>
              </li>
            ))}
          </ul>
          <LifePicker value={life} onChange={setLife} />
          {same && <p role="status" className="notice">Everything in this file is already here.</p>}
          <button type="button" className="primary" disabled={busy || same} onClick={bring}>Bring them in</button>
        </>
      )}
      {problem && <p role="alert" className="notice">{problem}</p>}
    </Sheet>
  )
}
