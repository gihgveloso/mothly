import { useEffect, useRef, useState, type FormEvent } from 'react'
import { art } from '../art'
import { applyActions, undoChanges } from '../core/apply'
import { landed, type Landed } from '../core/landed'
import { planDay, planSentence } from '../core/plan'
import type { Book, Change, DayState } from '../core/types'
import { saveProblem } from '../data/errors'
import { addToInbox, loadInbox, removeFromInbox, type InboxItem } from '../data/inbox'
import { InterpretError, interpret, interpretProblem } from '../data/interpret'
import { Icon } from './Icon'
import type { Day } from '../data/useDay'
import { RecordingError, startRecording, type Recording } from '../voice/record'

const EXAMPLES = [
  'took my meds',
  'gym at 6',
  'dormi 7 horas',
]

const MIC_PROBLEMS = {
  denied: 'The microphone is blocked. Type here instead, or allow it in your browser or phone settings.',
  insecure: 'The microphone only works on an address that starts with https. Type here for now.',
  unavailable: 'The microphone didn’t start. Type here instead, or try again in a moment.',
  empty: 'That was too short to hear. Hold on a little longer before you stop.',
}

/** Changes that the day itself doesn't hold. */
const elsewhere = (c: Change) => c.table === 'list_items' || c.table === 'series' || c.table === 'books'

/** What the person gave: typed words, or a recording. */
type Said = { text: string } | { audio: Blob }

interface Props {
  state: DayState
  commit: Day['commit']
  /** Names of the lists something can go to. */
  lists: string[]
  /** The shelf, for what is said about pages. */
  books?: Book[]
  /** The lists, the books or what repeats changed in the database. */
  onItems(): void
  /** Changes each time the person asks for a plan. */
  planId?: number
}

export function TellMeYourDay({ state, commit, lists, books = [], onItems, planId = 0 }: Props) {
  const [help, setHelp] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState<{ sentence: string; question: string } | null>(null)
  const [result, setResult] = useState<{ heard: string; lines: Landed[]; changes: Change[] } | null>(null)
  const [problem, setProblem] = useState('')
  const [inbox, setInbox] = useState<InboxItem[]>([])
  // State updates wait for the next render; this stops a double tap right away.
  const sending = useRef(false)
  const alive = useRef(true)
  const box = useRef<HTMLInputElement>(null)
  const recording = useRef<Recording | null>(null)
  const [mic, setMic] = useState<'off' | 'starting' | 'on'>('off')
  const [unsent, setUnsent] = useState<Blob | null>(null)

  useEffect(() => {
    alive.current = true
    loadInbox().then((items) => alive.current && setInbox(items), () => {})
    return () => {
      alive.current = false
      recording.current?.cancel()
      recording.current = null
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
  async function send(said: Said, fresh = false) {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    setResult(null)
    setUnsent(null)
    const previous = fresh ? null : asked
    const spoken = 'audio' in said
    const context = previous && `${previous.sentence}\n(You asked: ${previous.question})`
    const answer = (words: string) => (context ? `${context}\n(I answered: ${words})` : words)
    try {
      const reply = await interpret(
        spoken
          ? { audio: said.audio, ...(context && { text: `${context}\n(My answer is in the audio.)` }) }
          : { text: answer(said.text) },
        state,
        lists,
        books,
      )
      const clearBox = () => {
        if (!spoken && !fresh) setText('')
      }
      const full = answer(spoken ? reply.heard : said.text)
      if (reply.question) {
        setAsked({ sentence: full, question: reply.question })
        clearBox()
        return
      }
      const changes = await commit((s) => applyActions(s, reply.actions, new Date(), () => crypto.randomUUID(), books).changes)
      if (changes.some(elsewhere)) onItems()
      setResult({ heard: spoken ? reply.heard : '', lines: landed(changes, state.date), changes })
      setAsked(null)
      clearBox()
      await forget(full, previous?.sentence)
    } catch (error) {
      if (spoken) setUnsent(said.audio)
      if (!(error instanceof InterpretError)) setProblem(saveProblem(error))
      else {
        setProblem(interpretProblem(error.reason, spoken))
        if (error.reason === 'ai_unavailable' && !spoken) await keep(answer(said.text))
      }
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  async function plan() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setProblem('')
    setResult(null)
    try {
      const { actions } = await interpret({ text: planSentence(state, new Date()) }, state).catch((error: unknown) => {
        if (!(error instanceof InterpretError) || error.reason !== 'ai_unavailable') throw error
        setProblem('The AI isn’t answering, so your tasks went into the first free times.')
        return { actions: [] }
      })
      const changes = await commit((s) => planDay(s, actions, new Date(), () => crypto.randomUUID()))
      setResult({ heard: '', lines: landed(changes, state.date), changes })
    } catch (error) {
      setProblem(error instanceof InterpretError ? interpretProblem(error.reason) : saveProblem(error))
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  const planned = useRef(planId)
  useEffect(() => {
    if (planId === planned.current) return
    planned.current = planId
    void plan()
  })

  function micFailed(error: unknown) {
    setProblem(MIC_PROBLEMS[error instanceof RecordingError ? error.reason : 'unavailable'])
    box.current?.focus()
  }

  // Called straight from the tap: Safari only opens the microphone that way.
  async function speak() {
    if (mic !== 'off' || sending.current) return
    setMic('starting')
    setProblem('')
    setResult(null)
    setUnsent(null)
    try {
      const started = await startRecording(() => void finishSpeaking())
      if (!alive.current) return started.cancel()
      recording.current = started
      setMic('on')
    } catch (error) {
      setMic('off')
      micFailed(error)
    }
  }

  async function finishSpeaking() {
    const current = recording.current
    recording.current = null
    if (!current) return
    setMic('off')
    try {
      const audio = await current.stop()
      await send({ audio })
    } catch (error) {
      micFailed(error)
    }
  }

  function cancelSpeaking() {
    recording.current?.cancel()
    recording.current = null
    setMic('off')
  }

  async function undo() {
    if (!result) return
    setProblem('')
    try {
      await commit((s) => undoChanges(s, result.changes), { undo: true })
      if (result.changes.some(elsewhere)) onItems()
      setResult(null)
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (text.trim()) void send({ text: text.trim() })
  }

  return (
    <section className="card stack tell" aria-label="Tell me your day" aria-busy={busy}>
      <div className="tell-head">
        <button
          type="button"
          className="orb"
          aria-label={mic === 'on' ? 'Stop and send' : 'Speak'}
          data-listening={mic === 'on'}
          disabled={busy || mic === 'starting'}
          onClick={mic === 'on' ? finishSpeaking : speak}
        >
          <img src={art('retrato')} alt="" />
          <span><Icon name={mic === 'on' ? 'Check' : 'Speak'} /></span>
        </button>
        <div>
          <h2>Tell me your day</h2>
          <p className="soft">{mic === 'on' ? 'Listening. Tap again to send' : 'Tap Lumi and talk'}</p>
          <button type="button" className="link" aria-expanded={help} onClick={() => setHelp(!help)}>
            What can I say?
          </button>
        </div>
      </div>
      {help && (
        <ul className="notice plain">
          <li>What you did, like “tomei o remédio e bebi 2 copos de água”</li>
          <li>What’s coming, like “dentist tomorrow at 3” or “pilates terça e quinta às 9”</li>
          <li>What you read or need, like “li até a página 80” or “põe leite na lista”</li>
          <li>How it’s going, like “dormi 7 horas” or “I’m running half an hour late”</li>
        </ul>
      )}
      {asked && (
        <div className="notice row between" role="status">
          <span>{asked.question}</span>
          <button type="button" className="quiet" onClick={() => setAsked(null)}>
            Never mind
          </button>
        </div>
      )}
      {mic === 'on' && (
        <button type="button" className="quiet" onClick={cancelSpeaking}>
          Cancel
        </button>
      )}
      <form className="pill-field" onSubmit={submit}>
        <input
          ref={box}
          aria-label="Or type it here"
          placeholder={busy ? 'Reading…' : 'Or type it here'}
          value={text}
          maxLength={1500}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <button className="round rose" aria-label="Send" disabled={busy || !text.trim()}>
          <Icon name="Send" />
        </button>
      </form>

      {!text && !result && !asked && !busy && mic === 'off' && (
        <div className="examples" role="group" aria-label="Examples">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => setText(example)}>
              {example}
            </button>
          ))}
        </div>
      )}

      {problem && <p role="alert" className="notice">{problem}</p>}
      {unsent && (
        <div className="row">
          <button type="button" className="secondary small" disabled={busy} onClick={() => send({ audio: unsent })}>
            Try again
          </button>
          <button type="button" className="quiet" onClick={() => setUnsent(null)}>
            Discard recording
          </button>
        </div>
      )}

      {result && (
        <div className="landed" role="status">
          {result.heard && <p className="heard">{`“${result.heard}”`}</p>}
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
                <button type="button" className="quiet" disabled={busy} onClick={() => send({ text: item.text }, true)}>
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
