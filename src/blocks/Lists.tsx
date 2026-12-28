import { useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { listNames } from '../core/blocks'
import type { ListItem } from '../core/types'
import { newNote } from '../components/NoteSheet'
import { useDictation } from '../voice/useDictation'
import { AddButton, Block } from './Block'

interface Props {
  items: ListItem[]
  onAdd(item: ListItem): void
  onTick(item: ListItem): void
  onRemove(item: ListItem): void
}

export function Lists({ items, onAdd, onTick, onRemove }: Props) {
  const [made, setMade] = useState<string[]>([])
  const [list, setList] = useState('Groceries')
  const [text, setText] = useState('')
  const [naming, setNaming] = useState(false)
  const { mic, speak, problem } = useDictation(setText)
  const names = [...new Set([...listNames(items), ...made])]
  const shown = items.filter((i) => i.list === list).sort((a, b) => Number(a.done) - Number(b.done))

  function add(event: FormEvent) {
    event.preventDefault()
    // "eggs, milk and coffee" is three things when there are commas; otherwise it stays whole.
    const titles = (text.includes(',') ? text.split(/,|\s+(?:and|e)\s+/) : [text]).map((t) => t.trim()).filter(Boolean)
    for (const title of titles) onAdd({ ...newNote(list), title: title.slice(0, 300) })
    setText('')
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
                <input type="checkbox" className="tick" checked={item.done} onChange={() => onTick(item)} />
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
