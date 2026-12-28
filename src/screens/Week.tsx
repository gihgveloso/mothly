import { useEffect, useRef, useState } from 'react'
import { DayList } from '../components/DayList'
import { Icon } from '../components/Icon'
import { ImportSheet } from '../components/ImportSheet'
import { LIFE_NAMES } from '../components/LifePicker'
import { MonthGrid } from '../components/MonthGrid'
import { TaskSheet, newTask } from '../components/TaskSheet'
import { WeekGrid } from '../components/WeekGrid'
import { WeekStrip } from '../components/WeekStrip'
import { useColumns } from '../components/useColumns'
import { cycleDay, weekOf } from '../core/blocks'
import { addDays, localDate, parseDate } from '../core/date'
import { backwards, daysOf, planDelete, planSave, repeatInWords, type Item, type Plan } from '../core/series'
import { LIVES, type Change } from '../core/types'
import { count, dayAndMonth, weekday } from '../core/words'
import { readCycle } from '../data/cycle'
import { saveProblem } from '../data/errors'
import { readLocal, writeLocal } from '../data/storage'
import { useNow } from '../data/useNow'
import { useRange } from '../data/useRange'

const HIDDEN = 'week-hidden'
type Layer = (typeof LIVES)[number] | 'routines' | 'cycle'

const monthName = (date: string) => parseDate(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const newId = () => crypto.randomUUID()

/** The same day of another month, or its last one when that month is shorter. */
function otherMonth(date: string, by: number): string {
  const d = parseDate(date)
  const last = new Date(d.getFullYear(), d.getMonth() + by + 1, 0, 12)
  return localDate(new Date(last.getFullYear(), last.getMonth(), Math.min(d.getDate(), last.getDate()), 12))
}

/** Whole weeks, so that the month is a tidy square. */
function monthSpan(date: string): [string, string] {
  const first = `${date.slice(0, 7)}-01`
  const last = addDays(otherMonth(first, 1), -1)
  return [weekOf(first)[0], weekOf(last)[6]]
}

export function Week() {
  const today = localDate(useNow())
  const [date, setDate] = useState(today)
  const [view, setView] = useState<'week' | 'month'>('week')
  const week = weekOf(date)
  const [from, to] = view === 'week' ? [week[0], week[6]] : monthSpan(date)
  const { range, trouble, reload, save } = useRange(from, to)
  const wide = useColumns() > 1
  const [hidden, setHidden] = useState<Layer[]>(() => readLocal<Layer[]>(HIDDEN) ?? [])
  const [cycle] = useState(readCycle)
  const [sheet, setSheet] = useState<{ item: Item; isNew: boolean } | null>(null)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState<{ text: string; undo: Change[] } | null>(null)
  const [problem, setProblem] = useState('')
  const list = useRef<HTMLDivElement>(null)

  const shows = (layer: Layer) => !hidden.includes(layer)
  function toggle(layer: Layer) {
    const next = shows(layer) ? [...hidden, layer] : hidden.filter((l) => l !== layer)
    setHidden(next)
    writeLocal(HIDDEN, next)
  }
  const onCycle = (d: string) => {
    const day = cycle && shows('cycle') ? cycleDay(cycle.start, cycle.length, d) : null
    return day !== null && cycle !== null && day <= cycle.period
  }
  const seen = ({ task }: Item) => (task.routineId ? shows('routines') : !task.life || shows(task.life))
  // While another week loads, what is on screen would be the wrong one.
  const days = daysOf(range ?? { tasks: [], series: [], skips: [], routines: [], routineSkips: [] }, from, to, today)
    .map((d) => ({ ...d, items: d.items.filter(seen), cycle: onCycle(d.date) }))
  const picked = days.find((d) => d.date === date)

  async function run(plan: Plan, text?: string) {
    setProblem('')
    setNotice(null)
    try {
      await save(plan.changes)
      if (text) setNotice({ text, undo: plan.undo })
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }
  async function undo(changes: Change[]) {
    setNotice(null)
    try {
      await save(changes, { undo: true })
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }

  const open = (item: Item) => setSheet({ item, isNew: false })
  const add = (day: string, time: string | null = null) => setSheet({ item: { task: { ...newTask(day), time }, virtual: false, series: null }, isNew: true })
  const tick = (item: Item) => void run(planSave({ item, after: { ...item.task, done: !item.task.done }, repeat: null, scope: 'one', today, newId }))
  const move = (by: number) => setDate(view === 'week' ? addDays(date, 7 * by) : otherMonth(date, by))
  function pickDay(day: string) {
    setDate(day)
    list.current?.querySelector(`[data-date="${day}"]`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }
  useEffect(() => setNotice(null), [from])

  const agenda = (d: (typeof days)[number]) => (
    <section key={d.date} data-date={d.date} data-today={d.date === today} data-cycle={d.cycle}>
      <header className="row between">
        <h2>{d.date === today ? 'Today' : weekday(d.date)} <small>{dayAndMonth(d.date)}</small></h2>
        <button type="button" className="round tiny" aria-label={`Add to ${weekday(d.date)}`} onClick={() => add(d.date)}>
          <Icon name="Plus" />
        </button>
      </header>
      {d.items.length ? (
        <DayList label={`${weekday(d.date)}, ${dayAndMonth(d.date)}`} items={d.items} canTick={d.date <= today} onOpen={open} onTick={tick} />
      ) : (
        <p className="soft">{d.date < today ? 'Nothing written here.' : 'Open, for now.'}</p>
      )}
    </section>
  )

  return (
    <div className="stack loose calendar" aria-busy={!range && !trouble}>
      <header className="week-top">
        <div className="week-title">
          <p className="soft">{view === 'week' ? `${dayAndMonth(week[0])} to ${dayAndMonth(week[6])}` : 'My month'}</p>
          <h1>{monthName(date)}</h1>
        </div>
        <div className="row week-moves">
          <div className="row views" role="group" aria-label="View">
            <button type="button" className="chip" aria-pressed={view === 'week'} onClick={() => setView('week')}>Week</button>
            <button type="button" className="chip" aria-pressed={view === 'month'} onClick={() => setView('month')}>Month</button>
          </div>
          <div className="row steps-row">
            <button type="button" className="round tiny" aria-label={`Previous ${view}`} onClick={() => move(-1)}><Icon name="Back" /></button>
            <button type="button" className="chip" disabled={date === today} onClick={() => pickDay(today)}>Today</button>
            <button type="button" className="round tiny" aria-label={`Next ${view}`} onClick={() => move(1)}><Icon name="Next" /></button>
          </div>
        </div>
        <div className="row">
          <button type="button" className="round tiny" aria-label="Import a calendar" onClick={() => setImporting(true)}><Icon name="Import" /></button>
          <button type="button" className="primary small" onClick={() => add(date)}><Icon name="Plus" /> Add</button>
        </div>
      </header>

      <div className="layers" role="group" aria-label="What to show">
        {([...LIVES, 'routines', ...(cycle ? ['cycle' as const] : [])] as Layer[]).map((layer) => (
          <button key={layer} type="button" className="chip" data-life={layer} aria-pressed={shows(layer)} onClick={() => toggle(layer)}>
            <i className="life-dot" />
            {layer === 'routines' ? 'Routines' : layer === 'cycle' ? 'Cycle' : LIFE_NAMES[layer]}
          </button>
        ))}
      </div>

      {trouble && (
        <div className="notice row between">
          <p>{trouble === 'offline' ? 'You’re offline. My week needs a connection, and Today still shows your last day.' : 'My week didn’t load.'}</p>
          <button type="button" className="quiet" onClick={reload}>Try again</button>
        </div>
      )}

      {range && view === 'month' && (
        <div className="month">
          <MonthGrid days={days} today={today} picked={date} onPick={setDate} />
          <div className="card agenda">{picked && agenda(picked)}</div>
        </div>
      )}
      {range && view === 'week' && (wide ? (
        <WeekGrid days={days} today={today} onOpen={open} onAdd={add} />
      ) : (
        <>
          <div className="card"><WeekStrip date={date} today={today} complete={[]} onPick={pickDay} /></div>
          <div ref={list} className="card agenda">{days.map(agenda)}</div>
        </>
      ))}
      {range && view === 'week' && days.every((d) => !d.items.length) && <p className="soft">This week is open. Add the first thing, or say it to Lumi in Today.</p>}

      <div className="toast-area">
        {problem && <p role="alert" className="toast">{problem}</p>}
        <div role="status">
          {notice && (
            <div className="toast">
              <span>{notice.text}</span>
              <button type="button" className="quiet" onClick={() => undo(notice.undo)}>Undo</button>
              <button type="button" className="quiet" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
            </div>
          )}
        </div>
      </div>

      {importing && (
        <ImportSheet
          today={today}
          onClose={() => setImporting(false)}
          onImport={async (changes) => {
            await save(changes)
            setNotice({ text: `${count(changes.length, 'event')} brought in`, undo: backwards(changes) })
          }}
        />
      )}
      {sheet && (
        <TaskSheet
          key={sheet.item.task.id}
          task={sheet.item.task}
          isNew={sheet.isNew}
          series={sheet.item.series}
          onClose={() => setSheet(null)}
          onSave={(after, repeat, scope) => {
            setSheet(null)
            const plan = planSave({ item: sheet.isNew ? null : sheet.item, after, repeat, scope, today, newId })
            const where = repeat && !sheet.item.series ? repeatInWords(repeat).replace(/^./, (c) => c.toLowerCase()) : `${weekday(after.date)}, ${dayAndMonth(after.date)}`
            if (plan.changes.length) void run(plan, `${after.title}, ${where}`)
          }}
          onDelete={(scope) => {
            setSheet(null)
            void run(planDelete({ item: sheet.item, scope, known: range?.tasks ?? [], newId }), `${sheet.item.task.title} deleted`)
          }}
        />
      )}
    </div>
  )
}
