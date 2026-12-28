import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { art } from '../art'
import { AreaSheet } from '../blocks/AreaSheet'
import { CycleBlock } from '../blocks/CycleBlock'
import { Feel } from '../blocks/Feel'
import { Goals } from '../blocks/Goals'
import { Lists } from '../blocks/Lists'
import { Meds } from '../blocks/Meds'
import { Move } from '../blocks/Move'
import { Quest } from '../blocks/Quest'
import { Reading } from '../blocks/Reading'
import { Stars } from '../blocks/Stars'
import { Steps } from '../blocks/Steps'
import { Water } from '../blocks/Water'
import { BlockGrid } from '../components/BlockGrid'
import { CustomizeSheet } from '../components/CustomizeSheet'
import { stepTask } from '../components/GoalCard'
import { DayRings } from '../components/DayRings'
import { Icon } from '../components/Icon'
import { NextUp, type Focus } from '../components/NextUp'
import { ReviewSheet } from '../components/ReviewSheet'
import { ScoreRing } from '../components/ScoreRing'
import { SleepDial } from '../components/SleepDial'
import { TaskSheet, newTask } from '../components/TaskSheet'
import { TellMeYourDay } from '../components/TellMeYourDay'
import { Timeline } from '../components/Timeline'
import { WeekStrip } from '../components/WeekStrip'
import { useColumns } from '../components/useColumns'
import { applyActions, undoChanges } from '../core/apply'
import { listNames, swapped, weekOf, type Area, type BlockId, type Settings } from '../core/blocks'
import { addDays, localDate, localTime, toMinutes } from '../core/date'
import { planDelete, planSave, repeatInWords, weekdayOf, type Item } from '../core/series'
import { dayScore, leaveTheRest } from '../core/rules'
import { joinDay } from '../core/starter'
import { nextTask } from '../core/timeline'
import type { Action, Book, Change, DayState, Extras, Goal, Task } from '../core/types'
import { count, dayAndMonth, weekday } from '../core/words'
import { saveProfile, type Profile } from '../data/day'
import { saveProblem } from '../data/errors'
import { readLocal, removeLocal, writeLocal } from '../data/storage'
import { useBlocks } from '../data/useBlocks'
import { useBooks } from '../data/useBooks'
import { useDay } from '../data/useDay'
import { useGoals } from '../data/useGoals'
import { useItems } from '../data/useItems'
import { useNow } from '../data/useNow'
import { useSeries } from '../data/useSeries'
import { THEMES, currentTheme, setTheme } from '../theme'

const DELAYS = [
  [15, '15 min'],
  [30, '30 min'],
  [60, '1 hour'],
] as const

const FOCUS = 'focus'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

function describeMove(changes: Change[], date: string): string {
  const tasks = changes.filter((c) => c.table === 'tasks')
  const left = tasks.filter((c) => c.after?.date !== date).length
  const moved = tasks.length - left
  const parts = [moved && `${count(moved, 'thing')} moved`, left && `${count(left, 'thing')} left for another day`]
  const minimum = changes.some((c) => c.table === 'day_logs' && c.after.minimum && !c.before.minimum)
  return parts.filter(Boolean).join(', ') || (minimum ? 'Your day is already small enough' : 'Your day already fits')
}

interface Props {
  profile: Profile
  onProfile(profile: Profile): void
}

/** Brings a block to the middle of the screen. One taller than the free space starts at its top. */
function showBlock(e: MouseEvent, id: string) {
  const block = document.getElementById(`block-${id}`)
  if (!block) return
  e.preventDefault()
  const tall = block.getBoundingClientRect().height > window.innerHeight - 140
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  block.scrollIntoView({ block: tall ? 'start' : 'center', behavior: still ? 'auto' : 'smooth' })
  block.focus({ preventScroll: true })
}

export function Today({ profile, onProfile }: Props) {
  const now = useNow()
  const today = localDate(now)
  /** Another day of the week, when one is picked. */
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked ?? today
  const { state, commit, offline, failed, reload } = useDay(date, date === today, date > today)
  const blocks = useBlocks(date)
  const notes = useItems()
  const goals = useGoals(date)
  const shelf = useBooks()
  const repeating = useSeries()
  const columns = useColumns()
  const [sheet, setSheet] = useState<{ task: Task; isNew: boolean } | null>(null)
  const [open, setOpen] = useState<'customize' | 'review' | Area | null>(null)
  /** How the page was when arranging began, to go back to if it is cancelled. */
  const [before, setBefore] = useState<Pick<Settings, 'order' | 'hidden'> | null>(null)
  const arranging = before !== null
  function cancelArranging() {
    if (!before) return
    const { order, hidden } = blocks.settings
    if (order !== before.order || hidden !== before.hidden) void blocks.changeSettings(before)
    setBefore(null)
  }
  const cancel = useRef(cancelArranging)
  cancel.current = cancelArranging
  useEffect(() => {
    if (!arranging) return
    const leave = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('dialog[open]') && cancel.current()
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [arranging])
  const [shifting, setShifting] = useState(false)
  const [plan, setPlan] = useState(0)
  const [focus, setFocus] = useState<Focus | null>(() => readLocal<Focus>(FOCUS))
  const [notice, setNotice] = useState<{ text: string; changes: Change[] } | null>(null)
  const [problem, setProblem] = useState('')

  if (!state) {
    if (!failed) return <div aria-busy="true" />
    return (
      <div className="stack soon">
        <h1>Today didn’t load</h1>
        <p>Check your connection, then try again.</p>
        <button type="button" className="primary" onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  /** Saves changes; with a message, offers to undo them. */
  async function save(input: Change[] | ((s: DayState) => Change[]), message?: (changes: Change[]) => string, undo = false) {
    setProblem('')
    setNotice(null)
    try {
      const changes = await commit(input, { undo })
      if (changes.some((c) => c.table === 'books')) shelf.reload()
      if (message) setNotice({ text: message(changes), changes })
    } catch (error) {
      setProblem(saveProblem(error))
    }
  }
  const act = (action: Action, message?: (changes: Change[]) => string, books = shelf.books) =>
    save((s) => applyActions(s, [action], now, () => crypto.randomUUID(), books).changes, message)
  const newId = () => crypto.randomUUID()
  const seriesOf = (task: Task) => repeating.series.find((x) => x.id === task.seriesId) ?? null
  /** What is only planned is written down when it is saved, so here everything counts as written. */
  const itemOf = (s: DayState, id: string): Item | null => {
    const task = s.tasks.find((t) => t.id === id)
    return task ? { task, virtual: false, series: seriesOf(task) } : null
  }

  const { tasks, log, extras } = state
  const { settings, changeSettings } = blocks
  const changeExtras = (edit: Partial<Extras>) => save((s) => [{ table: 'day_extras', before: s.extras, after: { ...s.extras, ...edit } }])
  const isToday = state.date === today
  const minimumDay = () => act({ type: 'minimum_day' }, (c) => describeMove(c, state.date))
  const toggle = (t: Task) => {
    if (focus?.id === t.id) stopFocus()
    return act({ type: t.done ? 'uncomplete_task' : 'complete_task', taskId: t.id })
  }

  const goalDay = (goal: Goal) => {
    const task = tasks.find((t) => t.goalId === goal.id)
    return {
      task,
      steps: (goals.steps[goal.id] ?? 0) + Number(task?.done ?? false),
      onToggle: toggle,
      onPut: (g: Goal) => void save((s) => (s.tasks.some((t) => t.goalId === g.id) ? [] : [{ table: 'tasks', before: null, after: stepTask(g, s.date) }]), () => `${g.step} is in your day`),
    }
  }
  async function saveBook(book: Book, page: number) {
    const old = shelf.books.find((b) => b.id === book.id)
    // Going on with a book is reading, so it counts for the day. Anything else only corrects the shelf.
    const reads = old?.shelf === 'reading' && book.shelf === 'reading' && old.page !== page
    await shelf.save(reads ? book : { ...book, page })
    if (reads) await act({ type: 'reach_page', page, bookId: book.id }, () => `${book.title}, page ${page}`, [book])
  }
  const finishBook = (book: Book) =>
    save([{ table: 'books', before: book, after: { ...book, shelf: 'finished', finishedOn: today } }], () => `${book.title} finished`)

  // The closest task: the one being timed, then what is on now or next, then whatever was left behind.
  const next = isToday ? nextTask(tasks, now) : null
  const timed = isToday ? tasks.find((t) => t.id === focus?.id && !t.done) : undefined
  const closest = timed ?? next ?? tasks.filter((t) => !t.done).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))[0] ?? null
  const late = Boolean(closest?.time && toMinutes(closest.time) + closest.durationMin <= toMinutes(localTime(now)))
  function startFocus(task: Task) {
    const started = { id: task.id, start: Date.now() }
    setFocus(started)
    writeLocal(FOCUS, started)
  }
  function stopFocus() {
    setFocus(null)
    removeLocal(FOCUS)
  }

  async function changeWaterGoal(waterGoal: number) {
    setProblem('')
    onProfile({ ...profile, waterGoal })
    try {
      await saveProfile({ ...profile, waterGoal })
    } catch (error) {
      onProfile(profile)
      setProblem(saveProblem(error))
    }
  }

  // Lately, with what is on screen in place of what was loaded.
  const lately = blocks.glances.filter((g) => g.date !== state.date && g.date >= addDays(state.date, -6) && g.date < state.date)
  const lastWeek = Array.from({ length: 7 }, (_, i) => addDays(state.date, i - 6))
  const onDay = (d: string) => blocks.glances.find((g) => g.date === d)
  const nights = [...lately.map((g) => g.sleep), log.sleepMin].filter((n) => n !== null)
  const week = weekOf(date)
  const complete = [
    ...blocks.glances.filter((g) => g.date !== state.date && g.tasks > 0 && !g.open).map((g) => g.date),
    ...(tasks.length > 0 && tasks.every((t) => t.done) ? [state.date] : []),
  ]
  const workoutOn = (d: string) => (d === state.date ? extras.workout : blocks.days.some((x) => x.date === d && x.workout))
  const inArea = (area: Area) => tasks.filter((t) => t.routineId && settings.areas[t.routineId] === area).sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  const meds = inArea('meds')

  const content: Record<BlockId, () => ReactNode> = {
    sleep: () => (
      <SleepDial
        minutes={log.sleepMin}
        nights={nights}
        tasks={inArea('sleep')}
        onToggle={toggle}
        onAdd={() => setOpen('sleep')}
        onChange={(minutes) => act({ type: 'log_sleep', minutes })}
        onClear={() => save((s) => [{ table: 'day_logs', before: s.log, after: { ...s.log, sleepMin: null } }])}
      />
    ),
    water: () => (
      <Water glasses={log.waterGlasses} goal={profile.waterGoal} days={lastWeek.map((d) => ({ date: d, amount: d === state.date ? log.waterGlasses : (onDay(d)?.water ?? 0) }))} onAdd={(glasses) => act({ type: 'add_water', glasses })} onGoal={changeWaterGoal} />
    ),
    feel: () => <Feel mood={log.mood} minimum={log.minimum} days={lastWeek.map((d) => ({ date: d, mood: d === state.date ? log.mood : (onDay(d)?.mood ?? null) }))} onPick={(mood) => act({ type: 'set_mood', mood })} onMinimum={minimumDay} />,
    meds: () => <Meds tasks={meds} onToggle={toggle} onAdd={() => setOpen('meds')} />,
    move: () => (
      <Move
        date={state.date}
        done={extras.workout}
        days={week.map((d) => ({ date: d, workout: workoutOn(d) }))}
        goal={settings.workoutGoal}
        tasks={inArea('move')}
        onDone={(workout) => changeExtras({ workout })}
        onGoal={(workoutGoal) => changeSettings({ workoutGoal })}
        onToggle={toggle}
        onAdd={() => setOpen('move')}
      />
    ),
    steps: () => <Steps steps={extras.steps} goal={settings.stepGoal} onChange={(steps) => changeExtras({ steps })} onGoal={(stepGoal) => changeSettings({ stepGoal })} />,
    lists: () => <Lists items={notes.items} onAdd={notes.add} onTick={notes.tick} onRemove={notes.remove} />,
    goals: () => <Goals goals={goals.goals} today={today} dayOf={goalDay} onSave={goals.save} onRemove={goals.remove} />,
    reading: () => <Reading books={shelf.books} today={today} onBook={saveBook} onRemoveBook={shelf.remove} onFinish={finishBook} pages={extras.pages} goal={settings.pageGoal} days={lastWeek.map((d) => ({ date: d, amount: d === state.date ? extras.pages : (blocks.days.find((x) => x.date === d)?.pages ?? 0) }))} onChange={(pages) => act({ type: 'add_pages', pages: pages - extras.pages })} onGoal={(pageGoal) => changeSettings({ pageGoal })} />,
    quest: () => <Quest key={state.date} date={state.date} quest={extras.quest} done={extras.questDone} onChange={changeExtras} />,
    cycle: () => <CycleBlock date={state.date} minimum={log.minimum} onLighter={isToday ? minimumDay : undefined} />,
    stars: () => <Stars date={state.date} sign={settings.sign} onSign={(sign) => changeSettings({ sign })} />,
  }
  const trouble = problem || blocks.problem || notes.problem || goals.problem || shelf.problem
  const visible = settings.order.filter((id) => !settings.hidden.includes(id))
  const glance = (
    [
      ['water', 'Water', log.waterGlasses, profile.waterGoal],
      ['meds', 'Meds', meds.filter((t) => t.done).length, meds.length],
      ['steps', 'Steps', extras.steps, settings.stepGoal],
      ['reading', 'Pages', extras.pages, settings.pageGoal],
    ] as const
  ).filter(([id, , , of]) => visible.includes(id) && of > 0)
  const ahead = tasks.filter((t) => !t.done).slice(0, 2).map((t) => t.title)

  return (
    <div className="stack loose today" data-mood={log.mood ?? undefined} aria-busy={state.date !== date}>
      <header className="today-head">
        <div>
          <p className="soft">{`${weekday(state.date)}, ${dayAndMonth(state.date)}`}</p>
          <h1>
            {isToday ? greeting(now.getHours()) : 'Here’s'}
            {isToday ? ', ' : ' '}
            <em>{isToday && settings.name ? settings.name : isToday ? `it’s ${weekday(state.date)}` : weekday(state.date)}</em>
          </h1>
          <p className="soft summary">
            <b>Your day</b> {ahead.length ? `still has ${ahead.join(' and ')}` : tasks.length ? 'is all done' : 'is open'}
          </p>
        </div>
        <div className="head-tools">
          <ScoreRing score={dayScore(state, profile.waterGoal)} />
          <button type="button" className="round tiny" aria-label="Change the colours" onClick={() => setTheme(THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length])}>
            <Icon name="Theme" />
          </button>
        </div>
      </header>

      {offline && (
        <div className="notice pictured">
          <img src={art('sem-conexao')} alt="" />
          <p>{`You’re offline. This is ${weekday(state.date)} as last loaded, and changes won’t be saved.`}</p>
        </div>
      )}
      {log.minimum && (
        <div className="notice pictured">
          <img src={art('minimum')} alt="" />
          <p>Minimum day. The small things are enough today.</p>
        </div>
      )}

      <div className="top" data-rings={settings.rings}>
        <section className="card stack your-day" aria-label="Your day">
          <WeekStrip date={date} today={today} complete={complete} onPick={(d) => setPicked(d === today ? null : d)} />
          {isToday ? (
            tasks.length > 0 && (
              <NextUp
                task={closest}
                late={late}
                focus={timed ? focus : null}
                onStart={startFocus}
                onStop={stopFocus}
                onFinish={(t) => {
                  stopFocus()
                  void act({ type: 'complete_task', taskId: t.id }, () => `${t.title} done`)
                }}
              />
            )
          ) : (
            <div className="next-up">
              <p>{state.date > today ? 'You’re looking ahead. Arrange it as you like, and it will be waiting for you.' : 'This day has passed, but you can still fix what you logged.'}</p>
              <button type="button" className="secondary small" onClick={() => setPicked(null)}>
                Back to today
              </button>
            </div>
          )}
          <hr />
          <div className="row between">
            <h2>Your day</h2>
            <div className="row tools">
              <button type="button" className="round tiny" aria-label="Add a task" onClick={() => setSheet({ task: newTask(state.date), isNew: true })}>
                <Icon name="Plus" />
              </button>
              {isToday && (
                <>
                  <button type="button" className="primary small" disabled={!tasks.some((t) => !t.done && t.kind === 'flexible')} onClick={() => setPlan(plan + 1)}>
                    <Icon name="Plan" />
                    Plan with AI
                  </button>
                  <button type="button" className="secondary small" aria-expanded={shifting} onClick={() => setShifting(!shifting)}>
                    <Icon name="Shift" />
                    Shift
                  </button>
                </>
              )}
            </div>
          </div>
          {shifting && isToday && (
            <div className="stack late" role="group" aria-label="How late are you running?">
              <p>How late are you running?</p>
              <div className="row">
                {DELAYS.map(([delayMin, label]) => (
                  <button
                    key={delayMin}
                    type="button"
                    className="chip"
                    onClick={() => {
                      setShifting(false)
                      void act({ type: 'shift_day', delayMin }, (c) => describeMove(c, state.date))
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Timeline tasks={tasks} nextId={next?.id ?? null} onToggle={toggle} onOpen={(task) => setSheet({ task, isNew: false })} onStart={timed ? undefined : startFocus} />
          {isToday && tasks.length > 0 && (
            <button type="button" className="link review" onClick={() => setOpen('review')}>
              <Icon name="Theme" />
              Look back at today
            </button>
          )}
        </section>

        <div className="aside">
          {isToday && <TellMeYourDay state={state} commit={commit} lists={listNames(notes.items)} books={shelf.books} onItems={() => {
            notes.reload()
            shelf.reload()
            repeating.reload()
          }} planId={plan} />}
          {settings.rings && <DayRings state={state} waterGoal={profile.waterGoal} />}
        </div>
      </div>

      {glance.length > 0 && (
        <nav className="glance" aria-label="Jump to a block">
          {glance.map(([id, name, have, of]) => (
            <a key={id} href={`#block-${id}`} data-id={id} onClick={(e) => showBlock(e, id)}>
              <small>{name}</small>
              <span className="dots">{have.toLocaleString('en-US')}</span> /{of.toLocaleString('en-US')}
            </a>
          ))}
        </nav>
      )}

      <div className="row between blocks-head">
        <h2>{arranging ? 'Drag a block onto another' : 'Your blocks'}</h2>
        <div className="row">
          {arranging && (
            <button type="button" className="secondary small" onClick={cancelArranging}>
              <Icon name="Close" />
              Cancel
            </button>
          )}
          <button type="button" className={arranging ? 'primary small' : 'secondary small'} onClick={() => setBefore(arranging ? null : { order: settings.order, hidden: settings.hidden })}>
            <Icon name={arranging ? 'Check' : 'Move'} />
            {arranging ? 'Done' : 'Arrange'}
          </button>
          {!arranging && (
            <button type="button" className="secondary small" onClick={() => setOpen('customize')}>
              <Icon name="Sliders" />
              Choose blocks
            </button>
          )}
        </div>
      </div>
      {blocks.needsSetup && (
        <p className="notice">One step left for steps, lists, goals and reading to be saved: run supabase/migrations/002_blocks.sql in the Supabase SQL Editor, then reload.</p>
      )}
      <BlockGrid
        ids={visible}
        columns={columns}
        arranging={arranging}
        render={(id) => content[id]()}
        onSwap={(a, b) => changeSettings({ order: swapped(settings.order, a, b) })}
        onHide={(id) => changeSettings({ hidden: [...settings.hidden, id] })}
      />

      <div className="toast-area">
        {trouble && <p role="alert" className="toast">{trouble}</p>}
        <div role="status">
          {notice && (
            <div className="toast">
              <span>{notice.text}</span>
              {notice.changes.length > 0 && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => save((s) => undoChanges(s, notice.changes), undefined, true)}
                >
                  Undo
                </button>
              )}
              <button type="button" className="quiet" aria-label="Dismiss" onClick={() => setNotice(null)}>
                ×
              </button>
            </div>
          )}
        </div>
      </div>

      {open === 'customize' && <CustomizeSheet settings={settings} onChange={changeSettings} onClose={() => setOpen(null)} />}
      {open === 'review' && (
        <ReviewSheet
          state={state}
          canMove={leaveTheRest(state).length > 0}
          onClose={() => setOpen(null)}
          onMove={() => {
            setOpen(null)
            void save(leaveTheRest, (c) => `${count(c.length, 'thing')} left for tomorrow`)
          }}
        />
      )}
      {(open === 'meds' || open === 'move' || open === 'sleep') && (
        <AreaSheet
          area={open}
          areas={settings.areas}
          meals={settings.meals}
          onAreas={(areas) => changeSettings({ areas })}
          onNew={(routine) => routine.weekdays.includes(weekdayOf(state.date)) && void save([joinDay(routine, state.date)])}
          onClose={() => setOpen(null)}
        />
      )}
      {sheet && (
        <TaskSheet
          key={sheet.task.id}
          {...sheet}
          onClose={() => setSheet(null)}
          series={seriesOf(sheet.task)}
          onSave={(task, repeat, scope) => {
            setSheet(null)
            const says = repeat && !sheet.task.seriesId ? `${task.title}, ${repeatInWords(repeat).replace(/^./, (c) => c.toLowerCase())}` : task.date !== state.date ? `${sheet.isNew ? 'Added to' : 'Moved to'} ${weekday(task.date)}, ${dayAndMonth(task.date)}` : ''
            void save((s) => {
              const item = sheet.isNew ? null : itemOf(s, task.id)
              if (!sheet.isNew && !item) return []
              return planSave({ item, after: task, repeat, scope, today: s.date, newId }).changes
            }, says ? () => says : undefined).then(repeating.reload)
          }}
          onDelete={(scope) => {
            setSheet(null)
            void save((s) => {
              const item = itemOf(s, sheet.task.id)
              return item ? planDelete({ item, scope, known: s.tasks, newId }).changes : []
            }, () => `${sheet.task.title} deleted`).then(repeating.reload)
          }}
        />
      )}
    </div>
  )
}
