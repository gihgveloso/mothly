import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import type { DayState } from '../core/types'
import type { ListItem } from '../data/blocks'
import { InterpretError, interpret, interpretProblem } from '../data/interpret'
import { startRecording, type Recording } from '../voice/record'
import { AddButton, Block } from './Block'

const FIRST = ['Inbox', 'Groceries', 'Home', 'Ideas']

interface Props {
  items: ListItem[]
  state: DayState
  onSave(item: ListItem): void
  onRemove(item: ListItem): void
}

export function Lists({ items, state, onSave, onRemove }: Props) {
  const [made, setMade] = useState<string[]>([])
  const [list, setList] = useState('Groceries')
  const [text, setText] = useState('')
  const [naming, setNaming] = useState(false)
  const [mic, setMic] = useState<'off' | 'on' | 'reading'>('off')
  const [problem, setProblem] = useState('')
  const recording = useRef<Recording | null>(null)
  const names = [...new Set([...FIRST, ...items.map((i) => i.list), ...made])]
  const shown = items.filter((i) => i.list === list).sort((a, b) => Number(a.done) - Number(b.done))

  useEffect(() => () => recording.current?.cancel(), [])

  function add(event: FormEvent) {
    event.preventDefault()
    // "eggs, milk and coffee" is three things when there are commas; otherwise it stays whole.
    const titles = (text.includes(',') ? text.split(/,|\s+(?:and|e)\s+/) : [text]).map((t) => t.trim()).filter(Boolean)
    for (const title of titles) onSave({ id: crypto.randomUUID(), list, title: title.slice(0, 300), done: false })
    setText('')
  }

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
      const { heard } = await interpret({ audio: await current.stop() }, state)
      setText(heard.replace(/[.!]+$/, ''))
    } catch (error) {
      setProblem(error instanceof InterpretError ? interpretProblem(error.reason, true).replace('Your recording is still here', 'You can type it') : 'That was too short to hear. Try once more.')
    } finally {
      setMic('off')
    }
  }

  return (
    <Block id="lists" side={<AddButton label="Create a list" onClick={() => setNaming(true)} />}>
      {naming && (
        <form
          className="send-row"
          onSubmit={(e) => {
            e.preventDefault()
            const name = String(new FormData(e.currentTarget).get('name')).trim()
            if (!name) return
            setMade([...made, name])
            setList(names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name)
            setNaming(false)
          }}
        >
          <input name="name" aria-label="Name of the list" placeholder="Name of the list" maxLength={40} autoFocus />
          <button className="secondary small">Create</button>
        </form>
      )}
      <div className="list-tabs" role="group" aria-label="Lists">
        {names.map((name) => (
          <button key={name} type="button" className="chip" aria-pressed={list === name} onClick={() => setList(name)}>
            {name}
          </button>
        ))}
      </div>
      {shown.length ? (
        <ul className="checklist">
          {shown.map((item) => (
            <li key={item.id} data-done={item.done}>
              <label>
                <input type="checkbox" className="tick" checked={item.done} onChange={() => onSave({ ...item, done: !item.done })} />
                <span className="title">{item.title}</span>
              </label>
              {item.done && (
                <button type="button" className="ask" aria-label={`Remove ${item.title}`} onClick={() => onRemove(item)}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="soft">{`Nothing in ${list} yet.`}</p>
      )}
      <form className="pill-field" onSubmit={add}>
        <input aria-label={`Add to ${list}`} placeholder={mic === 'reading' ? 'Reading…' : `Add to ${list}`} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="round tiny" aria-label={mic === 'on' ? 'Stop listening' : 'Speak to the list'} aria-pressed={mic === 'on'} disabled={mic === 'reading'} onClick={speak}>
          <Icon name="Speak" />
        </button>
        <button className="round rose" aria-label="Add" disabled={!text.trim()}>
          <Icon name="Plus" />
        </button>
      </form>
      {problem && <p role="alert" className="notice">{problem}</p>}
    </Block>
  )
}
