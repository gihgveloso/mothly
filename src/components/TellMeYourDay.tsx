import { useEffect, useRef, useState, type FormEvent } from 'react'
import { applyActions, undoChanges } from '../core/apply'
import { landed, type Landed } from '../core/landed'
import type { Change, DayState } from '../core/types'
import { saveProblem } from '../data/errors'
import { addToInbox, loadInbox, removeFromInbox, type InboxItem } from '../data/inbox'
import { InterpretError, interpret, interpretProblem } from '../data/interpret'
import type { Day } from '../data/useDay'

const EXAMPLES = [
  'Took my meds and two glasses of water',
  'Gym at 6 and call mum tomorrow',
  'Dormi 7 horas e tô meia hora atrasada',
]

interface Props {
  state: DayState
  commit: Day['commit']
}

export function TellMeYourDay({ state, commit }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState<{ sentence: string; question: string } | null>(null)
  const [result, setResult] = useState<{ lines: Landed[]; changes: Change[] } | null>(null)
  const [problem, setProblem] = useState('')
  const [inbox, setInbox] = useState<InboxItem[]>([])
  // State updates wait for the next render; this stops a double tap right away.
  const sending = useRef(false)

  useEffect(() => {
    let alive = true
    loadInbox().then((items) => alive && setInbox(items), () => {})
    return () => {
      alive = false
    }
  }, [])

  async function forget(...sentences: (string | undefined)[]) {
    const item = inbox.find((i) => sentences.includes(i.text))
    if (!item) return
    setInbox((items) => items.filter((i) => i.id !== item.id))
    await removeFromInbox(item.id).catch(() => setInbox((items) => [...items, item]))
  }

  async function keep(sentence: string) {
    if (inbox.some((i) => i.text === sentence)) return
    try {
      const item = await addToInbox(sentence)
      setInbox((items) => [...items, item])
    } catch {
      setProblem('The AI isn’t answering and your sentence couldn’t be saved. It’s still in the box, try again in a moment.')
    }
  }

  /** `fresh` sends a saved sentence on its own, even if a question is on screen. */
  async function send(sentence: string, fresh = false) {
    if (sending.current || !sentence) return
    sending.current = true
    setBusy(true)
    setProblem('')
    setResult(null)
    const previous = fresh ? null : asked
    const full = previous
      ? `${previous.sentence}\n(You asked: ${previous.question})\n(I answered: ${sentence})`
      : sentence
    try {
      const reply = await interpret({ text: full }, state)
      if (reply.question) {
        setAsked({ sentence: full, question: reply.question })
        if (!fresh) setText('')
        return
      }
      const changes = await commit((s) => applyActions(s, reply.actions, new Date(), () => crypto.randomUUID()).changes)
      setResult({ lines: landed(changes, state.date), changes })
      setAsked(null)
      if (!fresh) setText('')
      await forget(full, previous?.sentence)
    } catch (error) {
      if (!(error instanceof InterpretError)) {
        setProblem(saveProblem(error))
        return
      }
      setProblem(interpretProblem(error.reason))
      if (error.reason === 'ai_unavailable') await keep(full)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  async function undo() {
    if (!result) return
    setProblem('')
    try {
      await commit((s) => undoChanges(s, result.changes), { undo: true })
      setResult(null)
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void send(text.trim())
  }

  return (
    <section className="card stack tell" aria-label="Tell me your day" aria-busy={busy}>
      <h2>Tell me your day</h2>
      {asked && (
        <div className="notice row between" role="status">
          <span>{asked.question}</span>
          <button type="button" className="quiet" onClick={() => setAsked(null)}>
            Never mind
          </button>
        </div>
      )}
      <form onSubmit={submit}>
        <label htmlFor="tell-box">Or type it here</label>
        <div className="send-row">
          <input
            id="tell-box"
            value={text}
            maxLength={1500}
            enterKeyHint="send"
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
          <button className="primary" disabled={busy || !text.trim()}>
            {busy ? 'Reading…' : 'Send'}
          </button>
        </div>
      </form>

      {!text && !result && !asked && !busy && (
        <div className="examples" role="group" aria-label="Examples">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => setText(example)}>
              {example}
            </button>
          ))}
        </div>
      )}

      {problem && <p role="alert" className="notice">{problem}</p>}

      {result && (
        <div className="landed" role="status">
          {result.lines.length > 0 ? (
            <ul aria-label="Where it went">
              {result.lines.map(({ what, where }, i) => (
                <li key={i}>
                  <b>{what}</b> <span>{where}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>That was already in place, so nothing changed.</p>
          )}
          <div className="row">
            {result.changes.length > 0 && (
              <button type="button" className="secondary small" onClick={undo}>
                Undo
              </button>
            )}
            <button type="button" className="quiet" onClick={() => setResult(null)}>
              Close
            </button>
          </div>
        </div>
      )}

      {inbox.length > 0 && (
        <ul className="saved" aria-label="Saved for later">
          {inbox.map((item) => (
            <li key={item.id}>
              <span>{item.text}</span>
              <div className="row">
                <button type="button" className="quiet" disabled={busy} onClick={() => send(item.text, true)}>
                  Send again
                </button>
                <button type="button" className="quiet" disabled={busy} onClick={() => forget(item.text)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
